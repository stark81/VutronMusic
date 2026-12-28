import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

async function loadPlugin(name, get, token = '') {
  const source = await readFile(
    new URL('../src/public/plugin/' + name + '.js', import.meta.url),
    'utf8'
  )
  const exports = {}
  const api = {
    db: { get: async () => ({ token, userId: 0 }) },
    store: { get: async () => ({ baseUrl: 'https://media.invalid' }) },
    http: { get }
  }
  runInNewContext(source, { api, exports, URL })
  await Promise.resolve()
  return exports
}

test('NetEase accepts a download grant and rejects trial, payment and missing URLs without playback fallback', async () => {
  const calls = []
  let reply
  const plugin = await loadPlugin('netease', async (url, params) => {
    if (url.endsWith('/top/artists')) return { code: 200, artists: [] }
    calls.push([url, params.id])
    return reply
  })
  const params = { id: 91, picUrl: 'https://p1.music.126.net/example.jpg?param=64y64' }
  const url = 'https://audio.invalid/download'
  reply = { code: 200, data: { code: 200, url } }
  const result = await plugin.downloadSource(params)
  assert.equal(result.url, url)
  assert.equal(result.coverUrl, 'https://p1.music.126.net/example.jpg?param=1024y1024')
  for (const data of [
    { url, freeTrialInfo: { start: 0, end: 30 } },
    [{ url, code: 403 }],
    { url: null }
  ]) {
    reply = { code: 200, data }
    const result = await plugin.downloadSource(params)
    assert.equal(result.code, 403)
    assert.equal(result.url, undefined)
  }
  assert.deepEqual(calls, Array(4).fill(['https://media.invalid/song/download/url', 91]))
})

test('Kugou requires an explicit download URL from the configured provider', async () => {
  let item = { url: 'https://audio.invalid/stream' }
  const plugin = await loadPlugin('kugou', async (url) =>
    url.endsWith('/register/dev') ? { data: {} } : { status: 1, data: [item] }
  )
  const params = { hash: 'sample' }
  assert.equal((await plugin.downloadSource(params)).code, 403)
  item = { download_url: 'https://audio.invalid/download', download_status: 0 }
  assert.equal((await plugin.downloadSource(params)).code, 403)
  item.download_status = 1
  assert.equal((await plugin.downloadSource(params)).url, item.download_url)
})

for (const name of ['jellyfin', 'emby']) {
  test(
    name + ' uses the server download endpoint, album cover and authentication header',
    async () => {
      const params = { id: 'song/2', coverId: 'album' }
      const guest = await loadPlugin(name, undefined)
      assert.equal((await guest.downloadSource(params)).code, 401)
      const plugin = await loadPlugin(name, undefined, 'test-token')
      const source = await plugin.downloadSource(params)
      assert.equal(source.url, 'https://media.invalid/Items/song%2F2/Download')
      assert.equal(new URL(source.coverUrl).pathname, '/Items/album/Images/Primary')
      assert.match(source.headers.Authorization, /Token="test-token"/)
    }
  )
}
