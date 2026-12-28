/**
 * 解析器已将重叠字幕拆成有序、不重叠的区间。歌词页在空档保持滚动位置，
 * 桌面只显示 [start, end) 内的字幕。所有时间均以秒为单位。
 */
export function subtitlePosition(
  lines: ReadonlyArray<{ start: number; end: number }>,
  time: number
) {
  let low = 0
  let high = lines.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (lines[mid].start <= time) low = mid + 1
    else high = mid
  }

  const index = low - 1
  const active = index >= 0 && time < lines[index].end
  return {
    index,
    visibleIndex: active ? index : -1,
    nextTime: active ? lines[index].end : lines[low]?.start
  }
}
