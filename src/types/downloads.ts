// UI snapshots must never include sourceContext, signed URLs or request headers.
export interface DownloadTask {
  id: string
  title: string
  artist: string
  playlist: string
  status: 'queued' | 'downloading' | 'completed' | 'failed' | 'cancelled'
  received: number
  total: number
  directory: string
  file?: string
  lyrics?: boolean
  cover?: boolean
  error?: string
  warnings?: string[]
  createdAt: number
  canRetry: boolean
}

export interface DownloadSnapshot {
  directory: string
  tasks: DownloadTask[]
}

export type DownloadUpdate =
  | DownloadSnapshot
  | { progress: Pick<DownloadTask, 'id' | 'received' | 'total'>[] }

export interface DownloadReply {
  state: DownloadSnapshot
  added?: number
  skipped?: number
  cancelled?: boolean
  error?: string
}
