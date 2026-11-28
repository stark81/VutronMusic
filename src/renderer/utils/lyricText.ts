/**
 * 歌词文本切片工具。
 *
 * 逐片扫光需要把一行拆成「按时间均分的最小单位」。最小单位必须是字素
 * （grapheme）而不是 UTF-16 码元，否则 emoji、组合附加符号会被劈成两半，
 * 渲染成替换字符。切分时 CJK 逐字、拉丁按词、空白和其他字符各自成组，
 * 避免把英文单词切开。
 */

let segmenter: Intl.Segmenter | null | undefined

function splitGraphemes(text: string): string[] {
  if (segmenter === undefined) {
    segmenter =
      typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
        : null
  }
  if (segmenter) {
    return Array.from(segmenter.segment(text), (item) => item.segment)
  }
  // 环境不支持 Intl.Segmenter 时按码点切，至少不会劈开代理对
  return Array.from(text)
}

const CJK = /^[\u3400-\u9fff\uf900-\ufaff]$/
const LATIN = /^[A-Za-z0-9_'’-]$/
const WHITESPACE = /^\s$/

/** 把歌词文本切成「CJK 单字 / 拉丁词 / 空白 / 其它」的 token 列表 */
export function tokenizeLyricText(text: string): string[] {
  const tokens: string[] = []
  let word = ''
  let space = ''

  const flushWord = () => {
    if (word) {
      tokens.push(word)
      word = ''
    }
  }
  const flushSpace = () => {
    if (space) {
      tokens.push(space)
      space = ''
    }
  }

  for (const grapheme of splitGraphemes(text)) {
    if (CJK.test(grapheme)) {
      flushWord()
      flushSpace()
      tokens.push(grapheme)
    } else if (LATIN.test(grapheme)) {
      flushSpace()
      word += grapheme
    } else if (WHITESPACE.test(grapheme)) {
      flushWord()
      space += grapheme
    } else {
      flushWord()
      flushSpace()
      tokens.push(grapheme)
    }
  }

  flushWord()
  flushSpace()
  return tokens
}
