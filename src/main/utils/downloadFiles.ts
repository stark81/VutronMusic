import { constants, createWriteStream } from 'node:fs'
import { copyFile, link, mkdtemp, open, readdir, rm, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { LyricLine } from '@/types/plugin'

export type DownloadResource =
  | { url: string; headers?: Record<string, string> }
  | { file: string }
  | { bytes: Uint8Array; mime?: string }

interface DownloadOptions {
  directory: string
  name: string
  audio: DownloadResource
  lyrics: (stagedAudio: string) => Promise<LyricLine[]>
  cover: (stagedAudio: string) => Promise<DownloadResource | undefined>
  signal: AbortSignal
  progress: (received: number, total: number) => void
}

class DownloadError extends Error {}

function errorCode(err: unknown) {
  return err instanceof Error && 'code' in err ? String(err.code) : ''
}

// 页面可以同时下载多首歌。不同编码、相同标题的任务也需要独占同一文件名主干。
const publishing = new Set<string>()

function safeStem(name: string) {
  const plain = name
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/^[.\s]+/, '')
  // 按完整字符截断，给序号和扩展名留出空间。
  let stem = ''
  for (const char of plain) {
    if (Buffer.byteLength(stem + char) > 210) break
    stem += char
  }
  stem = stem.replace(/[.\s]+$/, '') || '未命名'
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(stem) ? '_' + stem : stem
}

function time(seconds: number, vtt: boolean) {
  const ms = Math.round(seconds * 1000)
  const min = Math.floor(ms / 60000)
  const pad = (n: number, digits = 2) => String(n).padStart(digits, '0')
  const prefix = vtt ? pad(Math.floor(min / 60)) + ':' + pad(min % 60) : pad(min)
  return prefix + ':' + pad(Math.floor(ms / 1000) % 60) + '.' + pad(ms % 1000, 3)
}

function serializeLyrics(lines: LyricLine[]) {
  const vtt = lines.some((line) => line.timedSubtitle)
  const parts: string[] = []
  for (const line of lines) {
    if (!Number.isFinite(line.start) || line.start < 0) continue
    const text = [line.lyric, line.tlyric, line.rlyric]
      .map((item) => item?.text.trim().replace(/\r\n?/g, '\n'))
      .filter((value): value is string => !!value)
    if (!text.length) continue
    if (vtt) {
      if (!Number.isFinite(line.end) || line.end <= line.start) continue
      const cue = text
        .join('\n')
        .replace(/\n\s*\n/g, '\n')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      parts.push(time(line.start, true) + ' --> ' + time(line.end, true) + '\n' + cue + '\n')
    } else {
      const tag = '[' + time(line.start, false) + ']'
      for (const value of text) parts.push(tag + value.replace(/\n+/g, ' '))
    }
  }
  if (!parts.length) return
  return { ext: vtt ? 'vtt' : 'lrc', text: (vtt ? 'WEBVTT\n\n' : '') + parts.join('\n') + '\n' }
}

async function readResource(resource: DownloadResource, signal: AbortSignal) {
  if ('bytes' in resource) {
    return { body: Readable.from([resource.bytes]), total: resource.bytes.length }
  }
  if ('file' in resource) {
    // 检查与读取使用同一个文件描述符，不跟随任务排队期间被替换的符号链接。
    const flags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
    const input = await open(resource.file, flags)
    try {
      const stat = await input.stat()
      if (!stat.isFile()) throw new DownloadError('本地文件不可用')
      return { body: input.createReadStream({ signal }), total: stat.size }
    } catch (err) {
      await input.close()
      throw err
    }
  }
  let url = new URL(resource.url)
  let headers = resource.headers
  for (let hop = 0; hop <= 5; hop++) {
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
      throw new DownloadError('不支持的下载地址')
    }
    const response = await fetch(url, {
      headers: { ...headers, 'accept-encoding': 'identity' },
      redirect: 'manual',
      signal
    })
    const location = response.headers.get('location')
    if (location && [301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel()
      const next = new URL(location, url)
      // 包括自定义 API 密钥在内，跨源后不再转发任何原站请求头。
      if (next.origin !== url.origin) headers = undefined
      url = next
      continue
    }
    const encoded = response.headers.get('content-encoding')
    const total =
      encoded && encoded !== 'identity' ? 0 : Number(response.headers.get('content-length')) || 0
    const fullRange =
      response.headers.get('content-range') === 'bytes 0-' + (total - 1) + '/' + total
    if (!response.body || !(response.status === 200 || (response.status === 206 && fullRange))) {
      await response.body?.cancel()
      throw new DownloadError('音源未提供完整文件（HTTP ' + response.status + '）')
    }
    return {
      body: Readable.fromWeb(response.body as import('node:stream/web').ReadableStream<Uint8Array>),
      total
    }
  }
  throw new DownloadError('重定向次数过多')
}

// 每次传输只限制空闲时间，低速下载大文件时不设总时长上限。
async function transfer(
  source: DownloadResource,
  target: string,
  cancel: AbortSignal,
  progress?: DownloadOptions['progress']
) {
  const idle = new AbortController()
  const timer = setTimeout(() => idle.abort(), 60000)
  const signal = AbortSignal.any([idle.signal, cancel])
  try {
    const { body, total } = await readResource(source, signal)
    let received = 0
    await pipeline(
      body,
      async function* (input) {
        for await (const chunk of input) {
          timer.refresh()
          received += chunk.length
          if (!progress && received > 32 * 1024 * 1024) throw new DownloadError('封面过大')
          progress?.(received, total)
          yield chunk
        }
      },
      createWriteStream(target, { flags: 'wx' }),
      { signal }
    )
    if (!received || (total && received !== total)) throw new DownloadError('文件不完整')
    return received
  } catch (err) {
    if (idle.signal.aborted) throw new DownloadError('下载超时')
    throw err
  } finally {
    clearTimeout(timer)
  }
}

// 依据实际文件内容命名，拒绝伪装成媒体的登录页、错误 JSON 和播放列表。
async function extension(file: string, size: number, cover = false) {
  const input = await open(file, 'r')
  try {
    const head = Buffer.alloc(128)
    const read = async (offset: number) => {
      head.fill(0)
      return (await input.read(head, 0, head.length, offset)).bytesRead
    }
    const signature = (text: string, pos = 0) =>
      head.toString('latin1', pos, pos + text.length) === text
    if ((await read(0)) < 12) return
    if (cover) {
      if (signature('\xff\xd8\xff')) return 'jpg'
      if (signature('\x89PNG\r\n\x1a\n') && signature('IHDR', 12)) return 'png'
      if (signature('RIFF') && signature('WEBP', 8)) return 'webp'
      if (signature('GIF87a') || signature('GIF89a')) return 'gif'
      return
    }
    if (signature('ID3')) {
      // MP3 的封面可能占几 MB，跳过 ID3v2 后检查实际音频帧。
      const tag = head.subarray(6, 10).reduce((n, b) => n * 128 + (b & 127), 0)
      if ((await read(tag + 10)) < 4) return
    }
    if (signature('fLaC') && size > 42 && head.readUIntBE(5, 3) === 34) return 'flac'
    if (signature('RIFF') && signature('WAVE', 8) && size > 44) {
      const length = head.readUInt32LE(4)
      if (length === 0xffffffff || length + 8 <= size) return 'wav'
    }
    if (signature('FORM') && (signature('AIFF', 8) || signature('AIFC', 8))) return 'aiff'
    if (signature('OggS')) {
      if (head.includes('OpusHead')) return 'opus'
      if (head.includes('vorbis') || head.includes('FLAC')) return 'ogg'
    }
    if (signature('ftyp', 4)) {
      // 音频和视频可能都使用 isom/mp42。检查 moov 内的媒体类型，
      // 跳过 mdat 的负载，避免封面或压缩数据里的偶然匹配。
      for (let pos = 0, count = 0; pos < size && count < 256; count++) {
        if ((await read(pos)) < 8) return
        const length =
          head.readUInt32BE(0) === 1 ? Number(head.readBigUInt64BE(8)) : head.readUInt32BE(0)
        if (length < 8 || pos + length > size) return
        if (signature('moov', 4)) {
          const metadata = Buffer.alloc(Math.min(length, 1024 * 1024))
          await input.read(metadata, 0, metadata.length, pos)
          let hasAudio = false
          let offset = metadata.indexOf('hdlr')
          while (offset >= 0) {
            const type = metadata.toString('latin1', offset + 12, offset + 16)
            if (type === 'vide') return
            if (type === 'soun') hasAudio = true
            offset = metadata.indexOf('hdlr', offset + 4)
          }
          if (hasAudio) return 'm4a'
          return
        }
        pos += length
      }
    }
    if (head[0] === 0xff && (head[1] & 0xf6) === 0xf0) return 'aac'
    if (head[0] === 0xff && (head[1] & 0xe6) === 0xe2) return 'mp3'
  } finally {
    await input.close()
  }
}

// 插件的元数据查询本身可能不支持取消，拒绝迟到的结果，避免取消后再写盘。
async function metadata<T>(load: () => Promise<T>, cancel: AbortSignal) {
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(30000)])
  signal.throwIfAborted()
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(new DownloadError('获取信息超时'))
    signal.addEventListener('abort', abort, { once: true })
    Promise.resolve()
      .then(load)
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', abort))
  })
}

// 在同一卷内原子发布，目标若已存在（包括符号链接）绝不覆盖。
// exFAT 等无法创建硬链接的文件系统改为排他复制。
async function publish(source: string, target: string) {
  try {
    await link(source, target)
  } catch (err) {
    if (!['EXDEV', 'ENOTSUP', 'EOPNOTSUPP', 'EPERM', 'ENOSYS'].includes(errorCode(err))) throw err
    await copyFile(source, target, constants.COPYFILE_EXCL)
  }
}

async function saveGroup(opts: DownloadOptions, temp: string) {
  const { signal, directory } = opts
  const warnings: string[] = []
  const audio = path.join(temp, 'audio.partial')
  const size = await transfer(opts.audio, audio, signal, opts.progress)
  const ext = await extension(audio, size)
  if (!ext) throw new DownloadError('不支持的音频格式或无效的音频内容')

  const extras: { source: string; ext: string; label: string }[] = []
  const lyrics = path.join(temp, 'lyrics.partial')
  try {
    const data = serializeLyrics(await metadata(() => opts.lyrics(audio), signal))
    if (data) {
      await writeFile(lyrics, data.text, { flag: 'wx', signal })
      extras.push({ source: lyrics, ext: data.ext, label: '歌词' })
    }
  } catch {
    signal.throwIfAborted()
    warnings.push('歌词未保存')
  }
  const cover = path.join(temp, 'cover.partial')
  try {
    const picture = await metadata(() => opts.cover(audio), signal)
    if (picture) {
      const bytes = await transfer(picture, cover, signal)
      const format = await extension(cover, bytes, true)
      if (!format) throw new DownloadError('无效的图片')
      extras.push({ source: cover, ext: format, label: '封面' })
    }
  } catch {
    signal.throwIfAborted()
    warnings.push('封面未保存')
  }

  // 只要同名音频、歌词或封面已存在，整组一起改名，避免错配旧字幕。
  const taken = new Set<string>()
  for (const name of await readdir(directory)) {
    const stem = path.parse(name).name.normalize('NFKC').toLowerCase()
    taken.add(stem)
    if (/\.(vtt|srt|ass|ssa|lrc|txt)$/i.test(name)) {
      const plain = stem.replace(/\.(?:[a-z]{2,3})(?:[-_][a-z]{2,4})?$/, '')
      taken.add(plain)
      taken.add(plain.replace(/\.(mp3|flac|wav|aiff?|aifc|m4a|ogg|opus|aac)$/, ''))
    }
  }
  const base = safeStem(opts.name)
  for (let i = 1; ; i++) {
    signal.throwIfAborted()
    const stem = i === 1 ? base : base + ' (' + i + ')'
    if (taken.has(stem.normalize('NFKC').toLowerCase())) continue
    const target = path.join(directory, stem)
    const key = target.normalize('NFKC').toLowerCase()
    if (publishing.has(key)) continue
    publishing.add(key)
    const file = target + '.' + ext
    const saved = new Set<string>()
    const published: string[] = []
    try {
      await publish(audio, file)
      published.push(file)
      for (const part of extras) {
        signal.throwIfAborted()
        const dest = target + '.' + part.ext
        try {
          await publish(part.source, dest)
          published.push(dest)
          saved.add(part.source)
        } catch (err) {
          if (errorCode(err) === 'EEXIST') throw err
          warnings.push(part.label + '未保存')
        }
      }
      signal.throwIfAborted()
      return { file, lyrics: saved.has(lyrics), cover: saved.has(cover), warnings }
    } catch (err) {
      await Promise.all(published.map((f) => unlink(f)))
      if (errorCode(err) !== 'EEXIST') throw err
    } finally {
      publishing.delete(key)
    }
  }
}

export async function saveDownload(opts: DownloadOptions) {
  try {
    opts.signal.throwIfAborted()
    if (!path.isAbsolute(opts.directory)) throw new DownloadError('下载目录无效')
    const temp = await mkdtemp(path.join(opts.directory, '.vutron-'))
    try {
      return await saveGroup(opts, temp)
    } finally {
      await rm(temp, { recursive: true, force: true })
    }
  } catch (err) {
    if (opts.signal.aborted) {
      const cancelled = new Error('下载已取消')
      cancelled.name = 'AbortError'
      throw cancelled
    }
    if (err instanceof DownloadError) throw err
    if (errorCode(err) === 'ENOSPC') throw new DownloadError('磁盘空间不足')
    if (['EACCES', 'EPERM', 'EROFS'].includes(errorCode(err)))
      throw new DownloadError('没有文件访问权限')
    if (errorCode(err) === 'ENOENT') throw new DownloadError('文件或下载目录不存在')
    throw new DownloadError('下载失败，请检查网络和下载目录')
  }
}
