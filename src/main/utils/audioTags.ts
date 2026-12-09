import { MediaFile, parseFile } from 'music-metadata'
import type { IPicture } from 'music-metadata'

/** 封面类型：对应 ID3 APIC / FLAC PICTURE 的 type 3 */
export const FRONT_COVER = 'Cover (front)'

/** 需要整体升级为 ID3v2.4 的旧版 ID3 标签 */
const LEGACY_ID3 = ['ID3v2.2', 'ID3v2.3', 'ID3v1']
/** 标签本身就是 ID3 的容器 */
const ID3_CONTAINERS = ['MPEG', 'ADTS', 'WAVE']

/**
 * 是否为正面封面。MP4 的 covr 没有图片类型，按正面封面处理。
 */
const isFrontCover = (picture: IPicture) => !picture.type || picture.type === FRONT_COVER

/** 文件是否已内嵌正面封面 */
export const hasFrontCover = async (filePath: string) => {
  const { common } = await parseFile(filePath, { duration: false })
  return (common.picture ?? []).some(isFrontCover)
}

export interface TagEdit {
  /** 仅在文件没有对应标签时写入 */
  missing?: { title?: string; album?: string; artist?: string }
  /** 替换正面封面，其他图片（如封底）保留 */
  cover?: { format: string; data: Uint8Array }
}

/**
 * 修改音频文件的标签，未涉及的标签保持不变。
 *
 * 新文件先写在原文件旁边，写完才替换原文件；失败时原文件不变。
 * MP3 的 ID3v2.2/2.3 标签升级为 ID3v2.4（原有标签全部带过去），末尾的 ID3v1 一并去掉；
 * FLAC 前面多出的 ID3 标签并入 Vorbis Comment。
 */
export const editTags = async (filePath: string, edit: TagEdit) => {
  const file = await MediaFile.open(filePath, { duration: false })
  const { common, format } = file.metadata

  const { title, album, artist } = edit.missing ?? {}
  if (title && !common.title) common.title = title
  if (album && !common.album) common.album = album
  if (artist && !common.artist) common.artist = artist

  if (edit.cover) {
    common.picture = [
      ...(common.picture ?? []).filter((picture) => !isFrontCover(picture)),
      { format: edit.cover.format, data: edit.cover.data, type: FRONT_COVER }
    ]
  }

  const container = format.container ?? ''
  const tagTypes = format.tagTypes ?? []
  await file.save({
    replaceId3: ID3_CONTAINERS.includes(container) && tagTypes.some((t) => LEGACY_ID3.includes(t)),
    stripFlacId3: container === 'FLAC'
  })
}
