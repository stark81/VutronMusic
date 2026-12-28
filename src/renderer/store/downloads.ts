import { defineStore } from 'pinia'
import { computed, onScopeDispose, shallowRef } from 'vue'
import { useNormalStateStore } from './state'
import i18n from '../plugins/i18n'
import type { DownloadReply, DownloadSnapshot, DownloadUpdate } from '@/types/downloads'
import type { Track } from '@/types/plugin'

type DownloadAction =
  | 'list'
  | 'choose'
  | 'open'
  | 'retry'
  | 'cancel'
  | 'reveal'
  | 'clear'
  | 'cancel-all'
  | 'retry-all'

type Command =
  | { action: DownloadAction; id?: string }
  | { action: 'enqueue'; tracks: Track[]; playlist?: string }

export const useDownloadsStore = defineStore('downloads', () => {
  const { showToast } = useNormalStateStore()
  const { t } = i18n.global
  // The main process owns both the queue and the output directory.
  const snapshot = shallowRef<DownloadSnapshot>({ directory: '', tasks: [] })
  const directory = computed(() => snapshot.value.directory)
  const tasks = computed(() => snapshot.value.tasks)
  const activeCount = computed(
    () =>
      tasks.value.filter((task) => task.status === 'queued' || task.status === 'downloading').length
  )

  const request = async (command: Command) => {
    try {
      // Vue proxies cannot cross the preload bridge. Keep plugin contexts opaque.
      const reply: DownloadReply = await window.mainApi?.invoke(
        'music-download',
        command.action === 'enqueue' ? JSON.parse(JSON.stringify(command)) : command
      )
      snapshot.value = reply.state
      if (reply.error) showToast(reply.error)
      return reply
    } catch {
      showToast(t('downloads.actionFailed'))
    }
  }

  const execute = async (action: DownloadAction, id?: string) => {
    await request({ action, id })
  }

  const enqueue = async (tracks: Track[], playlist?: string): Promise<void> => {
    if (!tracks.length) return showToast(t('downloads.empty'))

    let added = 0
    let skipped = 0
    // Keep each IPC payload within the batch limit, even for a large library.
    for (let offset = 0; offset < tracks.length; offset += 5000) {
      const result = await request({
        action: 'enqueue',
        tracks: tracks.slice(offset, offset + 5000),
        playlist
      })
      if (!result || result.cancelled || result.error) return
      added += result.added ?? 0
      skipped += result.skipped ?? 0
    }
    showToast(t(skipped ? 'downloads.addedSkipped' : 'downloads.added', { count: added, skipped }))
  }

  if (window.env?.isElectron) {
    const onUpdate = (_event: unknown, state: DownloadUpdate) => {
      if ('progress' in state) {
        const updates = new Map(state.progress.map((item) => [item.id, item]))
        snapshot.value = {
          directory: directory.value,
          tasks: tasks.value.map((task) => {
            const progress = updates.get(task.id)
            return progress && task.status === 'downloading' ? { ...task, ...progress } : task
          })
        }
      } else snapshot.value = state
    }
    window.mainApi?.on('music-download-update', onUpdate)
    onScopeDispose(() => window.mainApi?.off('music-download-update', onUpdate))
    execute('list')
  }

  return { directory, tasks, activeCount, execute, enqueue }
})
