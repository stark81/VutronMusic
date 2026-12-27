import type { LyricLine } from '@/types/plugin'

interface Cue {
  start: number
  end: number
  text: string
}

// WebVTT 可省略小时，SRT 用逗号，ASS/SSA 的小数部分通常是百分秒。
function seconds(value: string): number {
  const match = /^(?:(\d+):)?([0-5]?\d):([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(value.trim())
  if (!match) return NaN
  const [, h = '0', m, s, fraction = ''] = match
  const whole = Number(h) * 3600 + Number(m) * 60 + Number(s)
  return (whole * 1000 + Number(fraction.padEnd(3, '0'))) / 1000
}

const entities: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  nbsp: ' ',
  quot: '"',
  apos: "'",
  lrm: '\u200e',
  rlm: '\u200f'
}

function decodeEntity(entity: string, name: string): string {
  if (Object.hasOwn(entities, name)) return entities[name]
  if (!name.startsWith('#')) return entity
  const code = name.startsWith('#x') ? parseInt(name.slice(2), 16) : Number(name.slice(1))
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity
}

function plainText(value: string): string {
  return value
    .replace(/\{\\[^{}]*\}/g, '') // SRT 中偶尔会出现 ASS 定位标签
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^<>\n]*>|<[\d:.]+>/gi, '')
    .replace(/&([a-z]+|#\d+|#x[\da-fA-F]+);/g, decodeEntity)
    .trim()
}

// 两种格式的基本单元都是可选的标识符、时间行及多行正文。
function parseVttOrSrt(source: string): Cue[] {
  const cues: Cue[] = []
  const timeline = /^([\d:.,]+)\s*-->\s*([\d:.,]+)(?:\s+.*)?$/
  for (const block of source.split(/\n[ \t]*\n+/)) {
    const lines = block.trim().split('\n')
    if (/^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0])) continue
    const index = lines[0].includes('-->') ? 0 : 1
    const times = timeline.exec(lines[index]?.trim() ?? '')
    if (!times) continue
    const text = plainText(lines.slice(index + 1).join('\n'))
    cues.push({ start: seconds(times[1]), end: seconds(times[2]), text })
  }
  return cues
}

function assText(value: string): string {
  let drawing = false
  return value
    .replace(/\{([^{}]*)\}|[^{}]+/g, (part, override) => {
      if (override === undefined) return drawing ? '' : part
      for (const match of override.matchAll(/\\p(\d+)/g)) drawing = Number(match[1]) > 0
      return ''
    })
    .replace(/\\[Nn]/g, '\n')
    .replace(/\\h/g, ' ')
    .trim()
}

function parseAss(source: string): Cue[] {
  const cues: Cue[] = []
  let inEvents = !/^\[Events\]/im.test(source)
  let start = 1
  let end = 2
  let text = 9
  for (const raw of source.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('[')) {
      inEvents = /^\[Events\]/i.test(line)
      continue
    }
    if (!inEvents) continue
    if (/^Format:/i.test(line)) {
      const fields = line
        .slice(7)
        .toLowerCase()
        .split(',')
        .map((field) => field.trim())
      start = fields.indexOf('start')
      end = fields.indexOf('end')
      text = fields.indexOf('text')
    }
    if (!/^Dialogue:/i.test(line) || start < 0 || end < 0 || text <= Math.max(start, end)) continue
    // ASS 和 SSA 都将 Text 放在最后，可以含任意逗号。
    const values = line.slice(9).split(',')
    if (values.length <= text) continue
    cues.push({
      start: seconds(values[start]),
      end: seconds(values[end]),
      text: assText(values.slice(text).join(','))
    })
  }
  return cues
}

// 播放器只有一个当前行索引，按起止事件切开重叠区间，让长句在短句结束后重新出现。
function toLyricLines(cues: Cue[]): LyricLine[] {
  const events: { time: number; cue: Cue }[] = []
  for (const cue of cues) {
    if (cue.text && cue.start < cue.end && Number.isFinite(cue.end)) {
      events.push({ time: cue.start, cue }, { time: cue.end, cue })
    }
  }
  events.sort((a, b) => a.time - b.time)
  const result: LyricLine[] = []
  const active = new Set<Cue>()
  let start = 0
  for (const { time, cue } of events) {
    if (active.size && start < time) {
      const text = [...active].map((line) => line.text).join('\n')
      result.push({ start, end: time, lyric: { text }, timedSubtitle: true })
    }
    if (time === cue.start) active.add(cue)
    else active.delete(cue)
    start = time
  }
  return result
}

/** null 交给原有 LRC 解析器；空数组说明没有可用字幕，应继续尝试其他候选。 */
export function parseSubtitle(text: string, extension: string): LyricLine[] | null {
  const source = text.trim().replace(/\r\n?/g, '\n')
  if (!source) return []
  if (/^WEBVTT(?:\s|$)/.test(source) || /^[ \t]*\d[\d:.,]*[ \t]*-->/m.test(source)) {
    return toLyricLines(parseVttOrSrt(source))
  }
  if (extension === '.ass' || extension === '.ssa' || /^Dialogue:/im.test(source)) {
    return toLyricLines(parseAss(source))
  }
  // LRC 的 [ar:] 等元信息不能单独作为有效歌词；保留逐字 YRC 的 [毫秒,时长] 格式。
  const lrc = /^\[\d+:[0-5]?\d(?:[.:]\d+)?\].+/m
  const yrc = /^\[\d+,\d+\]\(\d+,\d+,\d+\).+/m
  return lrc.test(source) || (extension === '.lrc' && yrc.test(source)) ? null : []
}
