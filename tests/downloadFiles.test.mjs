import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { saveDownload } from '../src/main/utils/downloadFiles.ts'
import { parseSubtitle } from '../src/main/utils/subtitleParser.ts'

function silentWave() {
  const bytes = Buffer.alloc(8044)
  bytes.write('RIFF')
  bytes.writeUInt32LE(bytes.length - 8, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(8000, 24)
  bytes.writeUInt32LE(8000, 28)
  bytes.writeUInt16LE(1, 32)
  bytes.writeUInt16LE(8, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(8000, 40)
  bytes.fill(128, 44)
  return bytes
}

const wav = silentWave()
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)
const plain = { start: 0.125, end: 0.4, lyric: { text: '示例' } }

async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'vutron-save-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const controller = new AbortController()
  const save = (options = {}) =>
    saveDownload({
      directory,
      audio: { bytes: wav },
      name: 'Demo',
      lyrics: async () => [],
      cover: async () => undefined,
      progress: () => {},
      signal: controller.signal,
      ...options
    })
  const file = (name) => path.join(directory, name)
  return { controller, save, file, directory }
}

async function server(t, handler) {
  const srv = createServer(handler)
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    srv.close()
    srv.closeAllConnections()
  })
  return 'http://127.0.0.1:' + srv.address().port
}

test('local export leaves originals untouched, groups all sidecars and escapes WebVTT', async (t) => {
  const { file, save, directory } = await fixture(t)
  await writeFile(file('Demo.wav'), wav)
  await writeFile(file('Demo (2).lrc'), 'keep')
  const cue = { ...plain, timedSubtitle: true, lyric: { text: 'A & B\n<c>示例</c>' } }
  const result = await save({
    audio: { file: file('Demo.wav') },
    lyrics: async () => [cue],
    cover: async () => ({ bytes: png, mime: 'image/jpeg' })
  })
  assert.deepEqual(result, {
    file: file('Demo (3).wav'),
    lyrics: true,
    cover: true,
    warnings: []
  })
  assert.deepEqual(await readFile(result.file), wav)
  assert.deepEqual(await readFile(file('Demo.wav')), wav)
  assert.deepEqual(await readFile(file('Demo (3).png')), png)
  assert.equal(await readFile(file('Demo (2).lrc'), 'utf8'), 'keep')
  const vtt = await readFile(file('Demo (3).vtt'), 'utf8')
  assert.deepEqual(parseSubtitle(vtt, '.vtt'), [cue])
  assert.equal((await readdir(directory)).length, 5)
})

test('download follows redirects without forwarding credentials and reports bytes', async (t) => {
  const { save, file } = await fixture(t)
  const progress = []
  let originHeaders, remoteHeaders
  const dest = await server(t, (req, res) => {
    remoteHeaders = req.headers
    res.writeHead(200, { 'content-length': wav.length, 'content-type': 'application/octet-stream' })
    res.write(wav.subarray(0, 180))
    res.end(wav.subarray(180))
  })
  const origin = await server(t, (req, res) => {
    if (req.url === '/cover') return res.end(png)
    if (req.url === '/start') return res.writeHead(302, { location: '/next' }).end()
    originHeaders = req.headers
    res.writeHead(307, { location: dest + '/song.mp3' }).end()
  })
  const headers = { authorization: 'test-token', 'x-test-key': 'test' }
  const result = await save({
    audio: { url: origin + '/start', headers },
    progress: (...values) => progress.push(values),
    cover: async () => ({ url: origin + '/cover' }),
    lyrics: async () => [{ ...plain, tlyric: { text: 'Example' } }]
  })
  assert.deepEqual(progress.at(-1), [wav.length, wav.length])
  assert.equal(originHeaders.authorization, headers.authorization)
  assert.equal(remoteHeaders.authorization, undefined)
  assert.equal(remoteHeaders['x-test-key'], undefined)
  assert.equal(result.file, file('Demo.wav'))
  assert.deepEqual(await readFile(result.file), wav)
  assert.deepEqual(await readFile(file('Demo.png')), png)
  assert.equal(await readFile(file('Demo.lrc'), 'utf8'), '[00:00.125]示例\n[00:00.125]Example\n')
})

test('concurrent jobs and symlinks cannot replace existing files', async (t) => {
  const { file, save, directory } = await fixture(t)
  await writeFile(file('keep'), 'original')
  await symlink(file('keep'), file('Demo.wav'))
  const entries = await Promise.all([save(), save(), save()])
  assert.equal(new Set(entries.map((e) => e.file)).size, 3)
  assert.equal(await readFile(file('Demo.wav'), 'utf8'), 'original')
  assert.equal((await readdir(directory)).length, 5)
  for (const entry of entries) assert.deepEqual(await readFile(entry.file), wav)
})

test('file names cannot escape, hide, preserve illegal characters, or exceed component limits', async (t) => {
  const { directory, save } = await fixture(t)
  for (const name of ['../.a\\b?c:*', '...', 'NUL', 'A' + '💬汉字'.repeat(100)]) {
    const result = await save({ name })
    const base = path.basename(result.file)
    assert.equal(path.dirname(result.file), directory)
    assert.ok(Buffer.byteLength(base) <= 255)
    assert.doesNotMatch(base, /^[.]|[\\/:*?"<>|]|^NUL[.]|�/)
  }
})

test('invalid media, short files and failed responses do not leak URLs or leave files', async (t) => {
  const { directory, save } = await fixture(t)
  const url = await server(t, (req, res) => {
    if (req.url.startsWith('/bad')) return res.writeHead(403).end()
    if (req.url.startsWith('/redirect')) return res.writeHead(302, { location: req.url }).end()
    if (req.url.startsWith('/partial')) return res.writeHead(206).end(wav)
    res.writeHead(200, { 'content-type': 'audio/mpeg' }).end('<html>not music!</html>')
  })
  for (const audio of [
    { bytes: wav.subarray(0, 1024) },
    { bytes: Buffer.alloc(0) },
    { bytes: Buffer.from('ID3!definitely not an MP3') },
    ...['bad', 'redirect', 'partial', 'html'].map((p) => ({
      url: url + '/' + p + '?token=private'
    }))
  ]) {
    await assert.rejects(
      save({ audio }),
      (err) => !/127\.0\.0|private|token|http:/.test(err.message)
    )
  }
  assert.deepEqual(await readdir(directory), [])
})

test('missing or invalid sidecars do not discard the audio', async (t) => {
  const { save, directory } = await fixture(t)
  const result = await save({
    cover: async () => ({ bytes: wav }),
    lyrics: async () => {
      throw new Error('private lyrics URL')
    }
  })
  assert.equal(result.cover, false)
  assert.equal(result.lyrics, false)
  assert.deepEqual(result.warnings, ['歌词未保存', '封面未保存'])
  assert.deepEqual(await readdir(directory), ['Demo.wav'])
})

test(
  'a server that sends no response times out without leaving partial files',
  { timeout: 4000 },
  async (t) => {
    const { save, directory } = await fixture(t)
    const url = await server(t, () => t.mock.timers.tick(61000))
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await assert.rejects(save({ audio: { url } }), /下载超时/)
    assert.deepEqual(await readdir(directory), [])
  }
)

test(
  'cancelling a stalled HTTP transfer or metadata query removes incomplete files',
  { timeout: 4000 },
  async (t) => {
    const { save, directory, controller } = await fixture(t)
    const url = await server(t, (req, res) => {
      res.writeHead(200)
      res.write(wav.subarray(0, 4096))
    })
    const other = new AbortController()
    await assert.rejects(
      save({
        signal: other.signal,
        lyrics: async () => {
          setImmediate(() => other.abort())
          return new Promise(() => {})
        }
      }),
      { name: 'AbortError' }
    )
    let size
    await assert.rejects(
      save({
        audio: { url },
        progress: (received) => {
          size = received
          controller.abort()
        }
      }),
      { name: 'AbortError' }
    )
    assert.equal(size, 4096)
    assert.deepEqual(await readdir(directory), [])
  }
)
