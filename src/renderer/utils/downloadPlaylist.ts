import type { PlaylistDetail, PluginAPI, PluginId, Track } from '@/types/plugin'

export type DownloadGroup = Pick<
  PlaylistDetail,
  'pluginId' | 'sourceContext' | 'tracks' | 'trackCount'
>

type FetchPage = (
  plugin: PluginId,
  params: Record<string, any>
) => Promise<PluginAPI['getPlaylistTracks']['result']>

export async function collectPlaylistTracks(groups: DownloadGroup[], fetchPage: FetchPage) {
  // Snapshot every source before fetching. Scrolling or changing pages must not
  // alter this request, or advance the list's own pagination cursor.
  const trackKey = (track: Track) =>
    track.id === '' ? JSON.stringify([track.name, track.sourceContext]) : track.id
  const sources = groups.map((group) => ({ ...group, tracks: group.tracks.slice() }))
  const tracks: Track[] = []
  let total = 0
  for (const source of sources) {
    total += Math.max(source.trackCount, source.tracks.length)
    let cursor = source.sourceContext
    const seen = new Set(source.tracks.map(trackKey))
    while (source.tracks.length < source.trackCount) {
      const page = await fetchPage(source.pluginId, cursor).catch(() => undefined)
      if (!page || page.code !== 200) break
      const previousSize = seen.size
      for (const track of page.data) {
        const key = trackKey(track)
        if (seen.has(key)) continue
        seen.add(key)
        source.tracks.push(track)
      }
      // Some plugins repeat the last page when a track is unavailable.
      if (seen.size === previousSize) break
      cursor = page.sourceContext
    }
    for (const track of source.tracks) tracks.push(track)
  }
  return { tracks, total }
}
