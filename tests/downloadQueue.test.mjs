import assert from 'node:assert/strict'
import { setImmediate as nextTurn } from 'node:timers/promises'
import test from 'node:test'
import { DownloadQueue } from '../src/main/utils/downloadQueue.ts'

function track(id, pluginId = 'library-test') {
  return {
    id,
    pluginId,
    name: 'Track ' + id,
    artists: [{ name: 'A' }, { name: 'B' }],
    picUrl: 'https://test.invalid/private',
    sourceContext: { privateContext: true }
  }
}

// 控制请求的完成顺序，不依赖外部服务或机器速度。
function setup(history = []) {
  const calls = []
  const changes = []
  const queue = new DownloadQueue(
    (task, item, signal, progress) => {
      const { promise, resolve, reject } = Promise.withResolvers()
      const finish = () => {
        const file = task.directory + '/' + task.title + '.wav'
        resolve({ file, lyrics: true, cover: false, warnings: [] })
      }
      calls.push({ task, item, signal, progress, finish, reject })
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      return promise
    },
    (progressOnly) => changes.push(progressOnly),
    history
  )
  return { queue, calls, changes }
}

test('playlist runs two at a time, keeps order, updates progress and survives an individual failure', async () => {
  const { queue, calls, changes } = setup()
  const songs = [1, 2, 3, 4].map((id) => track(id))
  assert.equal(queue.add(songs, '/dest', 'List'), 4)
  const [first, second, third, fourth] = queue.tasks
  assert.deepEqual(
    queue.tasks.map((task) => task.status),
    ['downloading', 'downloading', 'queued', 'queued']
  )
  assert.equal(first.artist, 'A、B')
  assert.equal(first.playlist, 'List')
  assert.equal(calls.length, 2)
  calls[0].progress(100, 1000)
  assert.equal(first.received, 100)
  assert.equal(first.total, 1000)
  assert.equal(changes.at(-1), true)
  calls[1].reject(new Error('没有可下载的音频'))
  await nextTurn()
  assert.equal(second.status, 'failed')
  assert.equal(second.error, '没有可下载的音频')
  assert.equal(third.status, 'downloading')
  assert.equal(fourth.status, 'queued')
  calls[0].progress(1000, 1000)
  calls[0].finish()
  await nextTurn()
  assert.equal(first.status, 'completed')
  assert.equal(first.file, '/dest/Track 1.wav')
  assert.equal(first.lyrics, true)
  assert.equal(first.cover, false)
  assert.equal(fourth.status, 'downloading')
  assert.deepEqual(
    calls.map((c) => c.item),
    songs
  )
  queue.clear()
  assert.deepEqual(queue.tasks, [third, fourth])
  assert.equal(queue.retry(second.id), 0)
  calls[2].finish()
  calls[3].finish()
  await nextTurn()
  queue.clear()
  assert.deepEqual(queue.tasks, [])
})

test('only equivalent active sources in the same destination are coalesced', async () => {
  const { queue, calls } = setup()
  const song = track(1)
  assert.equal(queue.add([song, song], '/a', 'List A'), 1)
  assert.equal(queue.add([song], '/a', 'List B'), 0)
  assert.equal(queue.add([song], '/b', 'List A'), 1)
  assert.equal(queue.add([track(1, 'other')], '/a', 'List A'), 1)
  assert.equal(queue.tasks.length, 3)
  const original = calls[0].task
  calls[0].reject(new Error('暂不可用'))
  await nextTurn()
  assert.equal(queue.retry(original.id, '/b'), 0)
  assert.equal(queue.retry(original.id, '/c'), 1)
  assert.equal(original.directory, '/c')
  assert.equal(queue.add([song], '/c', 'List A'), 0)
  assert.equal(queue.retry(original.id), 0)
  await queue.stop()
})

test('cancel one active and one waiting item, retry failures or a specific cancelled request', async () => {
  const { queue, calls } = setup()
  queue.add([track('a'), track('b'), track('c')], '/dest', '')
  const [a, b, c] = queue.tasks
  queue.cancel(c.id)
  queue.cancel(a.id)
  assert.ok(calls[0].signal.aborted)
  assert.equal(c.status, 'cancelled')
  assert.ok(!calls[1].signal.aborted)
  calls[1].progress(50, 300)
  calls[1].reject(new Error('网络错误'))
  await nextTurn()
  assert.equal(a.status, 'cancelled')
  assert.equal(a.error, undefined)
  assert.equal(b.status, 'failed')
  assert.equal(calls.length, 2)
  assert.equal(queue.retry(), 1)
  assert.equal(b.received, 0)
  assert.equal(b.total, 0)
  assert.equal(b.error, undefined)
  assert.equal(b.canRetry, false)
  assert.equal(queue.retry(c.id), 1)
  assert.equal(c.status, 'downloading')
  queue.cancel()
  await nextTurn()
  assert.ok(queue.tasks.every((task) => task.status === 'cancelled' && task.canRetry))
})

test('history excludes plugin context, never restarts interrupted downloads and keeps completed paths', async () => {
  const { queue, calls } = setup()
  queue.add([track('a'), track('b'), track('c'), track('d')], '/dest', 'List')
  calls[0].finish()
  await nextTurn()
  const serialized = JSON.stringify(queue.tasks)
  assert.doesNotMatch(serialized, /private|sourceContext|https:/)
  const restored = setup(JSON.parse(serialized))
  const [finished, ...interrupted] = restored.queue.tasks
  assert.equal(finished.status, 'completed')
  assert.equal(finished.file, '/dest/Track a.wav')
  assert.ok(interrupted.every((task) => task.status === 'failed' && !task.canRetry))
  assert.equal(restored.queue.retry(), 0)
  assert.equal(restored.calls.length, 0)
  await queue.stop()
})

test(
  'concurrent shutdown callers all drain, with no new work accepted',
  { timeout: 2000 },
  async () => {
    const { queue, calls } = setup()
    queue.add([track(1), track(2), track(3)], '/dest', 'List')
    await Promise.all([queue.stop(), queue.stop()])
    assert.equal(calls.length, 2)
    assert.ok(queue.tasks.every((task) => task.status === 'cancelled'))
    assert.equal(queue.add([track(4)], '/dest', 'List'), 0)
    assert.equal(queue.retry(queue.tasks[0].id), 0)
    assert.equal(queue.tasks.length, 3)
    await queue.stop()
  }
)

test('distinct tracks without service IDs keep their own opaque contexts', async () => {
  const { queue } = setup()
  const one = { ...track(''), sourceContext: { file: 'one' } }
  const two = { ...track(''), sourceContext: { file: 'two' } }
  assert.equal(queue.add([one, two, one], '/a', 'List'), 2)
  await queue.stop()
})
