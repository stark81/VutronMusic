const canvas = document.createElement('canvas')
const ctx = canvas.getContext('2d')!

const cache = new Map<string, number>()

/**
 * 用 canvas 预估每个词的渲染宽度，供桌面歌词窗口的 backgroundPosition 关键帧使用。
 * 歌词页已改为逐片扫光，不再依赖这里。
 */
export function measureWords(
  words: string[],
  font: string,
  fontSize: number,
  fontWeight: number = 600
): number[] {
  ctx.font = `${fontWeight} ${fontSize}px ${font}`
  return words.map((word) => {
    const key = `${font}|${fontSize}|${fontWeight}|${word}`
    let w = cache.get(key)
    if (w === undefined) {
      w = ctx.measureText(word).width
      cache.set(key, w)
    }
    return w
  })
}
