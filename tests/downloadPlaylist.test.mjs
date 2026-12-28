import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { collectPlaylistTracks } from '../src/renderer/utils/downloadPlaylist.ts'

const track = (id) => ({ id })
const group = (pluginId, trackCount, ...ids) => ({
  pluginId,
  trackCount,
  tracks: ids.map(track),
  sourceContext: {}
})

test('loads all pages including the last partial page in a large playlist', async () => {
  const playlist = group('online', 10001, 0)
  let nextId = 1
  let expected = playlist.sourceContext
  const result = await collectPlaylistTracks([playlist], async (pluginId, cursor) => {
    assert.equal(pluginId, playlist.pluginId)
    assert.equal(cursor, expected)
    const data = Array.from({ length: Math.min(137, 10001 - nextId) }, () => track(nextId++))
    expected = {}
    return { code: 200, data, sourceContext: expected }
  })
  assert.equal(result.total, 10001)
  assert.deepEqual(
    result.tracks,
    Array.from({ length: 10001 }, (_, i) => track(i))
  )
  assert.deepEqual(playlist.tracks, [track(0)])
})

test('snapshots favorite lists before loading and preserves IDs shared by different services', async () => {
  const first = group('stream', 2, 1)
  const second = group('local', 1, 1)
  const result = await collectPlaylistTracks([first, second], async (pluginId) => {
    assert.equal(pluginId, 'stream')
    second.tracks.push(track(3))
    return { code: 200, data: [track(1), track(2)], sourceContext: {} }
  })
  assert.deepEqual(result, { total: 3, tracks: [1, 2, 1].map(track) })
})

test('returns the available tracks and full count after duplicate, empty or failed pages', async () => {
  for (const response of [
    { code: 200, data: [track(1)] },
    { code: 200, data: [] },
    { code: 404 },
    new Error('offline')
  ]) {
    let calls = 0
    const result = await collectPlaylistTracks(
      [group('stream', 3, 1), group('local', 1, 2)],
      async () => {
        calls++
        if (response instanceof Error) throw response
        return response
      }
    )
    assert.equal(calls, 1)
    assert.deepEqual(result, { total: 4, tracks: [1, 2].map(track) })
  }
})

test('NetEase bounds metadata requests and retries a failed batch without losing progress', async () => {
  const source = await readFile(new URL('../src/public/plugin/netease.js', import.meta.url), 'utf8')
  const exports = {}
  const batches = []
  const api = {
    db: { get: async () => ({ userId: 0 }) },
    store: { get: async () => ({ baseUrl: 'https://example.invalid' }) },
    http: {
      get: async (url, params) => {
        if (url.endsWith('/top/artists')) return { code: 200, artists: [] }
        assert.equal(url, 'https://example.invalid/song/detail')
        const ids = params.ids.split(',').map(Number)
        batches.push(ids)
        if (batches.length === 2) return { code: 503 }
        return {
          code: 200,
          songs: ids
            .filter((id) => id !== 9)
            .reverse()
            .map((id) => ({ id })),
          privileges: [{ id: 14, fee: 1 }]
        }
      }
    }
  }
  runInNewContext(source, { api, exports })
  await Promise.resolve() // Let the plugin read its configured base URL.
  const trackIds = Array.from({ length: 1004 }, (_, i) => i + 1)
  const original = { id: 7, trackIds, loadedIDs: [1] }
  const first = await exports.getPlaylistTracks(original)
  assert.deepEqual(original.loadedIDs, [1])
  assert.equal(first.sourceContext.id, 7)
  assert.equal(first.data.find((song) => song.id === 14).playable, false)
  const rest = await exports.getPlaylistTracks(first.sourceContext)
  const end = await exports.getPlaylistTracks(rest.sourceContext)
  assert.equal(end.data.length, 0)
  assert.deepEqual(
    batches.map((ids) => ids.length),
    [500, 500, 500, 3]
  )
  assert.deepEqual(batches[1], batches[2])
  assert.deepEqual(
    [...first.data, ...rest.data].map(({ id }) => id),
    trackIds.filter((id) => id !== 1 && id !== 9)
  )
})
