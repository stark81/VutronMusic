import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import Store from 'electron-store'
import type { DownloadReply, DownloadSnapshot, DownloadUpdate } from '@/types/downloads'
import type { Track } from '@/types/plugin'
import { TrackSchema } from '../types/schemas'
import { DownloadQueue } from './utils/downloadQueue'
import { executeDownload, validDestination } from './utils/downloadSource'
import { grantPath } from './utils/pathGrants'
import { isExistingFile, isPathInsideResolved } from './utils/pathSafety'
import log from './log'

export function initMusicDownloads(win: BrowserWindow) {
  const history = new Store<DownloadSnapshot>({
    name: 'music-downloads',
    defaults: { directory: '', tasks: [] }
  })
  let directory = history.get('directory')
  let notifyTimer: ReturnType<typeof setTimeout> | undefined
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  const queue = new DownloadQueue(executeDownload, changed, history.get('tasks'))
  const snapshot = (): DownloadSnapshot => ({ directory, tasks: queue.tasks })

  function persist() {
    saveTimer = undefined
    try {
      history.store = { directory, tasks: queue.tasks.slice(0, 5000) }
    } catch {
      log.error('无法保存下载记录')
    }
  }

  // While bytes are arriving, send just the running transfers. A playlist can have thousands of entries.
  let fullUpdate = false
  function changed(progressOnly = false) {
    if (!progressOnly) fullUpdate = true
    if (!progressOnly && !saveTimer) saveTimer = setTimeout(persist, 450)
    if (notifyTimer) return
    notifyTimer = setTimeout(() => {
      notifyTimer = undefined
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        const update: DownloadUpdate = fullUpdate
          ? snapshot()
          : {
              progress: queue.tasks
                .filter((task) => task.status === 'downloading')
                .map(({ id, received, total }) => ({ id, received, total }))
            }
        fullUpdate = false
        win.webContents.send('music-download-update', update)
      }
    }, 150)
  }

  let choosing: Promise<boolean> | undefined
  function chooseDirectory() {
    choosing ??= dialog
      .showOpenDialog(win, {
        title: '选择下载目录',
        defaultPath: directory || app.getPath('music'),
        properties: ['openDirectory', 'createDirectory']
      })
      .then(({ canceled, filePaths }) => {
        if (canceled || !filePaths.length) return false
        const selected = grantPath(filePaths[0])
        if (!selected) throw new Error()
        directory = selected
        changed()
        return true
      })
      .finally(() => {
        choosing = undefined
      })
    return choosing
  }

  ipcMain.handle('music-download', async (_event, command): Promise<DownloadReply> => {
    const reply = (data: Omit<DownloadReply, 'state'> = {}) => ({ state: snapshot(), ...data })
    try {
      const { action, id, tracks, playlist } = command
      if (action === 'list') return reply()
      if (action === 'choose') return reply({ cancelled: !(await chooseDirectory()) })
      if (
        action === 'enqueue' ||
        action === 'retry' ||
        action === 'retry-all' ||
        action === 'open'
      ) {
        if (!directory && !(await chooseDirectory())) return reply({ cancelled: true })
        if (!validDestination(directory)) return reply({ error: '下载目录不可用，请重新选择' })
      }
      if (action === 'enqueue' && Array.isArray(tracks) && tracks.length <= 5000) {
        const songs: Track[] = []
        for (const item of tracks) {
          const parsed = TrackSchema.safeParse(item)
          if (parsed.success && parsed.data.pluginId && parsed.data.name) songs.push(parsed.data)
        }
        if (!songs.length) return reply({ error: '缺少有效的歌曲信息，请重新加载列表' })
        const added = queue.add(songs, directory, typeof playlist === 'string' ? playlist : '')
        return reply({ added, skipped: tracks.length - added })
      }
      if (action === 'open') {
        if (await shell.openPath(directory)) return reply({ error: '无法打开下载目录' })
      } else if (action === 'clear') queue.clear()
      else if (action === 'cancel-all') queue.cancel()
      else if (action === 'retry-all') queue.retry(undefined, directory)
      else if (typeof id === 'string' && id) {
        if (action === 'cancel') queue.cancel(id)
        else if (action === 'retry') queue.retry(id, directory)
        else if (action === 'reveal') {
          const task = queue.tasks.find((entry) => entry.id === id)
          if (
            !task?.file ||
            task.status !== 'completed' ||
            !validDestination(task.directory) ||
            !isExistingFile(task.file) ||
            !isPathInsideResolved(task.file, task.directory)
          ) {
            return reply({ error: '找不到已下载的文件' })
          }
          shell.showItemInFolder(task.file)
        }
      }
      return reply()
    } catch {
      return reply({ error: '下载操作失败，请检查目录及访问权限' })
    }
  })

  return async () => {
    await queue.stop()
    clearTimeout(notifyTimer)
    clearTimeout(saveTimer)
    persist()
  }
}
