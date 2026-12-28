import { randomUUID } from 'node:crypto'
import type { DownloadTask } from '../../types/downloads'
import type { Track } from '../../types/plugin'
import type { saveDownload } from './downloadFiles'

type Execute = (
  task: DownloadTask,
  track: Track,
  signal: AbortSignal,
  progress: (received: number, total: number) => void
) => ReturnType<typeof saveDownload>

function isActive(task: DownloadTask) {
  return task.status === 'queued' || task.status === 'downloading'
}

// Only public task metadata is persisted. Credentials and plugin contexts stay in memory.
export class DownloadQueue {
  tasks: DownloadTask[] = []
  private sources = new Map<string, Track>()
  private pending: DownloadTask[] = []
  private running = new Map<string, AbortController>()
  private stopping?: Promise<void>
  private execute: Execute
  private changed: (progressOnly?: boolean) => void
  private drained?: () => void

  constructor(
    execute: Execute,
    changed: (progressOnly?: boolean) => void,
    history: DownloadTask[] = []
  ) {
    this.execute = execute
    this.changed = changed
    this.tasks = history.map((task) => ({
      ...task,
      ...(isActive(task)
        ? { status: 'failed' as const, error: '上次退出时下载未完成，请重新添加歌曲' }
        : {}),
      canRetry: false
    }))
  }

  private key(track: Track, directory: string) {
    return JSON.stringify([
      directory,
      track.pluginId,
      track.id === '' ? [track.name, track.sourceContext] : String(track.id)
    ])
  }

  private activeKeys() {
    const keys = new Set<string>()
    for (const task of this.tasks) {
      const track = this.sources.get(task.id)
      if (track && isActive(task)) keys.add(this.key(track, task.directory))
    }
    return keys
  }

  add(tracks: Track[], directory: string, playlist: string) {
    if (this.stopping) return 0
    const keys = this.activeKeys()
    const items: DownloadTask[] = []
    for (const track of tracks) {
      const key = this.key(track, directory)
      if (keys.has(key)) continue
      keys.add(key)
      const task: DownloadTask = {
        id: randomUUID(),
        title: track.name,
        artist: track.artists
          .map((a) => a.name)
          .filter(Boolean)
          .join('、'),
        playlist,
        directory,
        status: 'queued',
        received: 0,
        total: 0,
        createdAt: Date.now(),
        canRetry: false
      }
      this.sources.set(task.id, track)
      items.push(task)
    }
    this.tasks = items.concat(this.tasks)
    this.pending.push(...items)
    this.pump()
    this.changed()
    return items.length
  }

  cancel(id?: string) {
    this.pending = this.pending.filter((task) => {
      if (id && task.id !== id) return true
      task.status = 'cancelled'
      task.canRetry = true
      return false
    })
    for (const [key, controller] of this.running) {
      if (!id || key === id) controller.abort()
    }
    this.changed()
  }

  retry(id?: string, directory?: string) {
    if (this.stopping) return 0
    const keys = this.activeKeys()
    let count = 0
    for (const task of this.tasks) {
      if (id ? task.id !== id : task.status !== 'failed') continue
      const track = this.sources.get(task.id)
      if (!track || !task.canRetry || isActive(task)) continue
      const key = this.key(track, directory || task.directory)
      if (keys.has(key)) continue
      keys.add(key)
      task.directory = directory || task.directory
      task.status = 'queued'
      task.received = task.total = 0
      task.canRetry = false
      delete task.error
      this.pending.push(task)
      count++
    }
    this.pump()
    this.changed()
    return count
  }

  clear() {
    this.tasks = this.tasks.filter((task) => {
      if (isActive(task)) return true
      this.sources.delete(task.id)
      return false
    })
    this.changed()
  }

  private pump() {
    while (!this.stopping && this.pending.length && this.running.size < 2) {
      const task = this.pending.shift()!
      task.status = 'downloading'
      const controller = new AbortController()
      this.running.set(task.id, controller)
      this.run(task, controller.signal)
    }
  }

  private async run(task: DownloadTask, signal: AbortSignal) {
    try {
      const result = await this.execute(
        task,
        this.sources.get(task.id)!,
        signal,
        (received, total) => {
          task.received = received
          task.total = total
          this.changed(true)
        }
      )
      Object.assign(task, result)
      task.status = 'completed'
      task.total = task.received
      this.sources.delete(task.id)
    } catch (error) {
      task.status = signal.aborted ? 'cancelled' : 'failed'
      task.canRetry = true
      if (!signal.aborted) task.error = error instanceof Error ? error.message : '下载失败'
    } finally {
      this.running.delete(task.id)
      this.pump()
      this.changed()
      if (!this.running.size) this.drained?.()
    }
  }

  stop() {
    if (!this.stopping) {
      this.stopping = new Promise<void>((resolve) => {
        this.drained = resolve
        if (!this.running.size) resolve()
      })
      this.cancel()
    }
    return this.stopping
  }
}
