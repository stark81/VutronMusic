// node tests/downloadDesktop.mjs <packaged executable> [screenshots directory]
// Only the directory chooser and a loopback Navidrome server are fixtures.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron } from 'playwright'

const [exe, evidence] = process.argv.slice(2)
assert(exe)
if (evidence) mkdirSync(evidence, { recursive: true })
const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'vutron-downloads-')))
const profile = path.join(root, 'profile')
const destination = path.join(root, '下载测试')
mkdirSync(destination)

// Four seconds of silent 8 kHz mono PCM and a single-pixel PNG.
const wav = Buffer.alloc(44 + 4 * 16000)
wav.write('RIFF')
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(8000, 24)
wav.writeUInt32LE(16000, 28)
wav.writeUInt16LE(2, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(wav.length - 44, 40)
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)
const tracks = ['first', 'retry', 'cancel'].map((id, idx) => ({
  id,
  title: idx < 2 ? '同名测试' : '取消与重试',
  artist: '本机测试',
  albumId: 'album',
  album: '下载管理',
  duration: 4,
  trackNumber: idx + 1,
  size: wav.length
}))
const playlist = { id: 'test', name: '下载测试歌单', songCount: tracks.length }
const attempts = new Map()
const server = createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://127.0.0.1')
  const id = searchParams.get('id')
  const json = (data) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(data))
  }
  if (pathname === '/auth/login') return json({ id: 'client', token: 'test-token' })
  if (pathname === '/api/playlist') return json([playlist])
  if (pathname === '/api/playlist/test/tracks') {
    if (req.headers['x-nd-authorization'] !== 'Bearer test-token') return res.writeHead(401).end()
    return json(tracks)
  }
  if (pathname.startsWith('/api/')) {
    res.setHeader('X-Total-Count', '0')
    return json([])
  }
  if (pathname === '/rest/getCoverArt')
    return res.writeHead(200, { 'Content-Type': 'image/png' }).end(png)
  if (pathname === '/rest/download') {
    if (!searchParams.get('t') || searchParams.get('u') !== 'listener')
      return res.writeHead(401).end()
    const count = (attempts.get(id) || 0) + 1
    attempts.set(id, count)
    if (id === 'retry' && count === 1) return res.writeHead(403).end()
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length })
    if (id === 'cancel' && count === 1) {
      // Hold this request halfway through until the UI cancels it.
      res.write(wav.subarray(0, wav.length / 2))
      return
    }
    return res.end(wav)
  }
  const line = [
    { start: 500, value: 'line ' + id },
    { start: 2000, value: 'second line' }
  ]
  return json({
    'subsonic-response': { status: 'ok', lyricsList: { structuredLyrics: [{ line }] } }
  })
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
const errors = []
let app, win
const snap = async (name) => {
  if (evidence && win) await win.screenshot({ path: path.join(evidence, name + '.png') })
}
const launch = async () => {
  app = await electron.launch({
    executablePath: exe,
    args: ['--user-data-dir=' + profile],
    timeout: 45000,
    env: { ...process.env, NODE_ENV: 'production' }
  })
  assert(await app.evaluate(({ app }) => app.isPackaged))
  assert.equal(realpathSync(await app.evaluate(({ app }) => app.getPath('userData'))), profile)
  win = await app.firstWindow()
  win.setDefaultTimeout(20000)
  win.on('pageerror', (error) => errors.push(error.message))
  win.on('console', (msg) => {
    if (msg.type() === 'error' && msg.text().includes('pluginMethodCall'))
      console.log(msg.text().slice(0, 180))
  })
  await win.waitForFunction(() =>
    document
      .querySelector('#app')
      ?.__vue_app__?.config.globalProperties.$pinia._s.get('pluginMusic')
      ?.services.some((s) => s.code === 'navidrome')
  )
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })
  }, destination)
}
const state = () =>
  win.evaluate(
    async () => (await window.mainApi.invoke('music-download', { action: 'list' })).state
  )
const row = (status) => win.locator('.download-task[data-status="' + status + '"]')
const verifyFiles = (tasks) => {
  assert.equal(tasks.length, 3)
  assert.equal(new Set(tasks.map((t) => t.file)).size, 3)
  const lyrics = []
  for (const task of tasks) {
    assert.equal(task.status, 'completed')
    assert.equal(task.playlist, playlist.name)
    assert.equal(task.received, wav.length)
    assert(task.cover && task.lyrics)
    assert.equal(path.dirname(task.file), destination)
    assert.equal(path.extname(task.file), '.wav')
    const stem = task.file.slice(0, -4)
    assert(readFileSync(task.file).equals(wav))
    assert(readFileSync(stem + '.png').equals(png))
    lyrics.push(readFileSync(stem + '.lrc', 'utf8'))
  }
  assert.equal(readdirSync(destination).length, 9)
  for (const track of tracks) assert(lyrics.some((value) => value.includes('line ' + track.id)))
}

try {
  await launch()
  const login = await win.evaluate(async (url) => {
    const stores = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
    const music = stores.get('pluginMusic')
    music.enableLibrary = false
    music.enableStream = true
    stores.get('player').volume = 0
    const address = await music.pluginMethodCall('navidrome', 'updateBaseUrl', { url })
    if (address.code !== 200) return 'set URL failed'
    const result = await music.pluginMethodCall('navidrome', 'doLogin', {
      userName: 'listener',
      pwd: 'local-test'
    })
    if (result.code !== 200) return 'login failed'
    music.users.navidrome = result.data
    music.handleStatusChange('navidrome', 'login')
    location.hash = '/Playlist/navidrome/' + encodeURIComponent(JSON.stringify({ id: 'test' }))
    return 'login'
  }, base)
  assert.equal(login, 'login')
  await win.locator('.playlist-info .title').filter({ hasText: playlist.name }).first().waitFor()
  await win.locator('.download-playlist').first().click()
  await win.locator('.download-nav').first().click()
  await win.locator('.downloads-page').waitFor()
  await row('completed').first().waitFor()
  await row('failed').first().waitFor()
  await win.waitForFunction(() => {
    const progress = document.querySelector('.download-task progress')
    return progress && progress.value > 0 && progress.value < progress.max
  })
  await snap('playlist-progress')
  console.log('PASS playlist download, partial transfer progress, independent HTTP 403')
  await row('downloading').locator('[data-action="cancel"]').click()
  await row('cancelled').waitFor()
  assert.equal(readdirSync(destination).length, 3)
  await row('cancelled').locator('[data-action="retry"]').click()
  await win.locator('[data-action="retry-all"]').click()
  await row('completed').nth(2).waitFor()
  const saved = await state()
  assert.equal(saved.directory, destination)
  verifyFiles(saved.tasks)
  assert.deepEqual(Object.fromEntries(attempts), { first: 1, retry: 2, cancel: 2 })
  assert.doesNotMatch(JSON.stringify(saved), /test-token|local-test|sourceContext|127\.0\.0\.1/)
  await snap('playlist-complete')
  console.log(
    'PASS cancellation, cleanup, both retries, separate names, WAV, LRC, PNG and directory'
  )
  await app.close()
  app = win = undefined
  await launch()
  await win.locator('.download-nav').first().click()
  await row('completed').nth(2).waitFor()
  const restored = await state()
  assert.equal(restored.directory, destination)
  verifyFiles(restored.tasks)
  await win.locator('[data-action="clear"]').click()
  await win.locator('.downloads-page .empty').waitFor()
  assert.equal((await state()).tasks.length, 0)
  verifyFiles(restored.tasks)
  assert.deepEqual(errors, [])
  console.log('PASS restart, history, directory and clearing records without deleting files')
} catch (e) {
  console.error('Renderer errors', errors, 'download attempts', Object.fromEntries(attempts))
  if (win && !win.isClosed()) {
    await snap('playlist-error').catch(() => {})
    console.error('Downloads', await state().catch(() => null))
  }
  throw e
} finally {
  await app?.close().catch(() => {})
  server.close()
  server.closeAllConnections()
  rmSync(root, { recursive: true, force: true })
}
