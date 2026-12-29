import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import { parseFile } from 'music-metadata'
import { getLyricFromMetadata, parseLyricString } from './index'
import type { Track } from '@/types/plugin'
import type { DownloadTask } from '@/types/downloads'
import { PluginResultSchema } from '../../types/schemas'
import { findCachedAudio, findLocalTrackAudio } from '../dbHelpers'
import { pluginManager } from '../pluginManager'
import store from '../store'
import { isGrantedLocalResource, isGrantedPath } from './pathGrants'
import { isExistingDirectory, isExistingFile } from './pathSafety'
import { saveDownload, type DownloadResource } from './downloadFiles'
import { resolveDownloadableUrl } from './streamUrl'
import type { PluginInstance } from './pluginManager'

export function validDestination(directory: string): boolean {
  return (
    isExistingDirectory(directory) &&
    fs.realpathSync(directory) === directory &&
    isGrantedPath(directory)
  )
}

async function localCover(file: string): Promise<DownloadResource | undefined> {
  const { dir, name } = path.parse(file)
  for (const stem of [name, 'cover', 'folder']) {
    for (const ext of ['jpg', 'png', 'jpeg', 'webp', 'gif']) {
      const candidate = path.join(dir, stem + '.' + ext)
      if (isExistingFile(candidate) && isGrantedLocalResource(candidate)) {
        return { file: candidate }
      }
    }
  }
  return undefined
}

// Source lookup can outlive an HTTP request in a plugin worker. Do not tie up
// a queue slot after cancellation or let a service error expose a signed URL.
async function lookup(plugin: PluginInstance, method: string, track: Track, signal: AbortSignal) {
  const limit = AbortSignal.any([signal, AbortSignal.timeout(30000)])
  limit.throwIfAborted()
  return new Promise<unknown>((resolve, reject) => {
    const timeout = () => reject(new Error('请求音源超时'))
    limit.addEventListener('abort', timeout, { once: true })
    Promise.resolve()
      .then(() => plugin.call(method, track.sourceContext))
      .then(resolve, () => reject(new Error('音源未提供下载，请检查账号权限或服务连接')))
      .finally(() => limit.removeEventListener('abort', timeout))
  })
}

function audioCachePath(): string {
  return (
    (store.get('settings.autoCacheTrack.path') as string) ||
    path.join(app.getPath('userData'), 'audioCache')
  )
}

/**
 * 播放地址回退：音源拒绝提供 downloadSource（版权/权限/会员）时，
 * 直接复用「能播放的地址」或磁盘上已有的播放缓存。
 */
async function resolvePlaybackFallback(
  plugin: PluginInstance,
  track: Track,
  signal: AbortSignal
): Promise<{
  audio: DownloadResource
  cover: () => Promise<DownloadResource | undefined>
  lyricParams: Record<string, any>
}> {
  // 1. 已经缓存过的音频文件：直接复制到下载目录
  const cached = findCachedAudio(String(track.id), audioCachePath())
  if (
    cached?.filePath &&
    isExistingFile(cached.filePath) &&
    isGrantedLocalResource(cached.filePath)
  ) {
    return {
      audio: { file: cached.filePath },
      cover: () => localCover(cached.filePath),
      lyricParams: track.sourceContext
    }
  }

  // 2. 播放接口拿到的地址（包括 vutron:// 代理地址）
  const parsed = PluginResultSchema.songUrl.safeParse(
    await lookup(plugin, 'songUrl', track, signal)
  )
  if (!parsed.success || parsed.data.code !== 200) {
    throw new Error('音源未提供可下载的播放地址')
  }
  const data = parsed.data.data
  if (data.cueDuration) throw new Error('不支持单独导出 CUE 分轨')

  for (const raw of data.url) {
    if (!raw) continue

    if (raw.startsWith('vutron://get-plugin-asset')) {
      // Emby / Jellyfin 的播放地址由插件 getStream 给出真实 URL + 鉴权头
      let address: URL
      try {
        address = new URL(raw)
      } catch {
        continue
      }
      if (address.searchParams.get('type') !== 'stream') continue
      if (address.searchParams.get('plugin') !== track.pluginId) continue
      const id = address.searchParams.get('id')
      if (!id) continue
      const stream = await plugin.call('getStream', { id })
      if (stream?.url) {
        return {
          audio: { url: stream.url, headers: stream.headers },
          cover: async () => undefined,
          lyricParams: track.sourceContext
        }
      }
      continue
    }

    const direct = resolveDownloadableUrl(raw)
    if (!direct) continue
    return {
      audio: { url: direct, headers: undefined },
      cover: async () => undefined,
      lyricParams: track.sourceContext
    }
  }
  throw new Error('音源未提供可下载的播放地址')
}

async function resolveSource(plugin: PluginInstance, track: Track, signal: AbortSignal) {
  if (plugin.meta.type === 'local') {
    const audio = findLocalTrackAudio(String(track.id))
    if (
      !plugin.builtIn ||
      !audio ||
      !isGrantedLocalResource(audio.filePath) ||
      !isExistingFile(audio.filePath) ||
      (track.filePath && audio.filePath !== track.filePath)
    ) {
      throw new Error('本地原文件不可用，请检查目录或重新扫描')
    }
    const result = PluginResultSchema.songUrl.safeParse(
      await lookup(plugin, 'songUrl', track, signal)
    )
    if (!result.success || result.data.data.cueDuration) throw new Error('不支持单独导出 CUE 分轨')
    return {
      audio: { file: audio.filePath },
      cover: () => localCover(audio.filePath),
      lyricParams: { filePath: audio.filePath }
    }
  }

  // 能播放就能下载：先试完整下载接口，失败再回退到播放地址 / 本地播放缓存
  let parsed: ReturnType<typeof PluginResultSchema.downloadSource.safeParse>
  try {
    parsed = PluginResultSchema.downloadSource.safeParse(
      await lookup(plugin, 'downloadSource', track, signal)
    )
  } catch {
    parsed = PluginResultSchema.downloadSource.safeParse(undefined)
  }
  if (!parsed.success || !parsed.data.url || parsed.data.code !== 200) {
    return resolvePlaybackFallback(plugin, track, signal)
  }
  const { url, headers, coverUrl } = parsed.data
  const resource = (raw: string) => {
    try {
      const address = new URL(raw)
      if (plugin.meta.type === 'stream' || !plugin.builtIn || headers) {
        const base = store.get(`plugins.${track.pluginId}.baseUrl`) as string
        if (address.origin !== new URL(base).origin) throw new Error()
      }
      if (!['https:', 'http:'].includes(address.protocol) || address.username || address.password)
        throw new Error()
      return { url: address.href, headers }
    } catch {
      throw new Error('音源返回了无效的下载地址')
    }
  }
  return {
    audio: resource(url),
    cover: async () => (coverUrl ? resource(coverUrl) : undefined),
    lyricParams: track.sourceContext
  }
}

export async function executeDownload(
  task: DownloadTask,
  track: Track,
  signal: AbortSignal,
  progress: (received: number, total: number) => void
) {
  const plugin = pluginManager.get(track.pluginId)
  if (
    !plugin ||
    !plugin.meta.type ||
    plugin.meta.type === 'online' ||
    !store.get('pluginEnable')[plugin.meta.type]
  ) {
    throw new Error('请先启用对应的音乐来源')
  }
  const source = await resolveSource(plugin, track, signal)
  if (!validDestination(task.directory)) throw new Error('下载目录不可用，请重新选择')
  // Read embedded metadata only if the service did not supply a sidecar.
  let embedded: ReturnType<typeof parseFile> | undefined
  const readEmbedded = (audio: string) => (embedded ??= parseFile(audio))
  return saveDownload({
    directory: task.directory,
    name: [task.artist, task.title].filter(Boolean).join(' - '),
    audio: source.audio,
    lyrics: async (audio) => {
      const result = PluginResultSchema.getLyric.safeParse(
        await plugin.call('getLyric', source.lyricParams).catch(() => undefined)
      )
      if (result.success && result.data.code === 200 && result.data.data.length)
        return result.data.data
      if (plugin.meta.type !== 'local') {
        const lyrics = getLyricFromMetadata(await readEmbedded(audio))
        if (lyrics) return parseLyricString(lyrics)
      }
      if (!result.success || result.data.code !== 200) throw new Error()
      return []
    },
    cover: async (audio) => {
      const picture = await source.cover()
      if (picture) return picture
      const embeddedCover = (await readEmbedded(audio)).common.picture?.[0]
      if (embeddedCover) return { bytes: embeddedCover.data, mime: embeddedCover.format }
    },
    signal,
    progress
  })
}
