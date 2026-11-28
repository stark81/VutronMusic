<template>
  <div ref="lineRef" class="lyric-line">
    <template v-if="splitMode">
      <span v-for="(chunk, i) in lyricChunks" :key="`l${i}`">{{ chunk.text }}</span>
    </template>
    <span v-else>{{ item.lyric.text }}</span>
  </div>
  <div v-if="translation" ref="translationRef" class="translation">
    <template v-if="splitMode">
      <span v-for="(chunk, i) in translationChunks" :key="`t${i}`">{{ chunk.text }}</span>
    </template>
    <span v-else>{{ translation.text }}</span>
  </div>
</template>

<script setup lang="ts">
import { lyricLine, TranslationMode, word } from '@/types/music.d'
import { computed, toRefs, onBeforeUnmount, ref, watch } from 'vue'
import { measureWords } from '../utils/lyricMeasure'
import { tokenizeLyricText } from '../utils/lyricText'

type lyricType = 'lyric' | 'translation'
type AnimationStatus = 'play' | 'pause' | 'finish' | 'reset'

/** 时间片：text 为渲染内容，start/end 为歌曲绝对毫秒时间 */
interface Chunk {
  text: string
  start: number
  end: number
}

interface ChunkAnimation {
  animation: Animation
  /** 相对行首的毫秒数 */
  start: number
  duration: number
  /** 所属轨道：0 歌词、1 翻译。两条轨道可以同时有片在唱 */
  track: number
}

const props = withDefaults(
  defineProps<{
    item: lyricLine
    idx: number
    currentIndex: number
    translationMode: TranslationMode
    playing: boolean
    playbackRate?: number
    isWordByWord: boolean
    isMini?: boolean
    /**
     * 拆分模式：非当前行保持「一行一个 span」，当前行才拆成逐时间片 span，
     * 并且任意时刻只让「正在唱的那一片」跑动画。桌面歌词窗口不传，保持旧实现。
     */
    perWord?: boolean
    lyricFont?: string
    lyricFontSize?: number
  }>(),
  {
    playbackRate: 1.0,
    isMini: false,
    perWord: false,
    lyricFont: 'system-ui',
    lyricFontSize: 28
  }
)

const { translationMode, item } = toRefs(props)

const lyricMap: Record<TranslationMode, TranslationMode> = {
  tlyric: 'tlyric',
  rlyric: 'rlyric',
  none: 'none'
}

const animationActionMap: Record<AnimationStatus, (an: Animation) => void> = {
  play: (an) => an.play(),
  pause: (an) => an.pause(),
  finish: (an) => an.finish(),
  reset: (an) => {
    an.pause()
    an.currentTime = 0
  }
}

const lineRef = ref<HTMLElement | null>(null)
const translationRef = ref<HTMLElement | null>()

const animations = {
  lyric: null as Animation | null,
  translation: null as Animation | null
}

const scrollAnimations = {
  lyric: null as Animation | null,
  translation: null as Animation | null
}

const translation = computed(() => {
  const modeKey = lyricMap[translationMode.value] as keyof lyricLine
  return props.item[modeKey] as { text: string; info?: word[] } | null
})

const lineStartMs = computed(() => props.item.start * 1000)
const lineEndMs = computed(() => Math.max(props.item.end * 1000, lineStartMs.value + 1))

/**
 * 人声实际覆盖的区间：有逐字时间时取首字 start → 末字 end，并夹在行区间内。
 * 翻译没有逐字时间时按这段区间均分，避免把扫光拖到末字之后的间奏里
 * （既和演唱不同步，也会让本该静止的尾巴继续跑动画）。
 */
const vocalRange = computed(() => {
  const info = props.item.lyric.info
  const first = info?.[0]?.start
  const last = info?.at(-1)?.end
  const from =
    typeof first === 'number' && Number.isFinite(first)
      ? Math.max(lineStartMs.value, first)
      : lineStartMs.value
  const to =
    typeof last === 'number' && Number.isFinite(last)
      ? Math.min(last, lineEndMs.value)
      : lineEndMs.value
  return { from, to: Math.max(to, from + 1) }
})

const isActive = computed(() => props.idx === props.currentIndex)
const wordMode = computed(() => props.perWord && props.isWordByWord && !props.isMini)
/** 只有当前行才拆成逐片 span；其余行保持单 span（ADR-0006 Phase 2 的 merge/separate） */
const splitMode = computed(() => wordMode.value && isActive.value)

const splitByInfo = (info: word[], text: string): Chunk[] | null => {
  const joined = info.map((w) => w.word).join('')
  if (joined !== text && joined.trim() !== text.trim()) return null
  return info.map((w) => ({ text: w.word, start: w.start, end: w.end }))
}

const normalizeChunks = (list: Chunk[]): Chunk[] =>
  list.map((c) => ({
    text: c.text,
    start: Math.max(0, c.start),
    end: Math.max(c.end, c.start + 1)
  }))

/**
 * 翻译没有逐字时间戳时，按字符均匀切片：
 * 每片都从自己的左边缘长出来、时间上首尾相接，观感仍是一条连续的扫光，
 * 但任意一帧只会重绘其中一小段。
 */
const splitTextEvenly = (text: string, start: number, end: number): Chunk[] => {
  if (!text) return []
  // 以「中日韩单字 / 拉丁单词 / 空白 / 其它」为最小单位切分，避免把英文单词劈开；
  // 最小单位是字素，emoji 的 ZWJ 序列、组合附加符号都不会被劈成两半
  const tokens = tokenizeLyricText(text)
  if (!tokens.length) return []
  const total = tokens.reduce((acc, t) => acc + t.length, 0)
  const duration = Math.max(end - start, 1)
  const target = Math.max(3, Math.ceil(total / 16))

  const chunks: Chunk[] = []
  let buffer = ''
  let from = 0
  let pos = 0
  const flush = () => {
    if (!buffer) return
    chunks.push({
      text: buffer,
      start: start + (duration * from) / total,
      end: start + (duration * pos) / total
    })
    buffer = ''
    from = pos
  }
  for (const token of tokens) {
    buffer += token
    pos += token.length
    if (pos - from >= target) flush()
  }
  flush()
  return chunks
}

const lyricChunks = computed<Chunk[]>(() => {
  if (!splitMode.value) return []
  const info = props.item.lyric.info
  if (info?.length) {
    const split = splitByInfo(info, props.item.lyric.text)
    if (split) return normalizeChunks(split)
  }
  // 没有逐字时间：整行一片，退回「整行扫光」
  return [{ text: props.item.lyric.text, start: lineStartMs.value, end: lineEndMs.value }]
})

const translationChunks = computed<Chunk[]>(() => {
  if (!splitMode.value) return []
  const trans = translation.value
  if (!trans?.text) return []
  const info = trans.info
  if (info && info.length > 1) {
    const split = splitByInfo(info, trans.text)
    if (split) return normalizeChunks(split)
  }
  return splitTextEvenly(trans.text, vocalRange.value.from, vocalRange.value.to)
})

// ── 逐片动画状态 ─────────────────────────────────────────────
const chunkAnimations: ChunkAnimation[] = []
let wordState: AnimationStatus = 'reset'
let wordRate = props.playbackRate || 1
let anchorElapsed = 0
let anchorPerf = 0
let syncTimer: ReturnType<typeof setTimeout> | null = null

const clearSyncTimer = () => {
  if (syncTimer !== null) {
    clearTimeout(syncTimer)
    syncTimer = null
  }
}

const cancelChunkAnimations = () => {
  clearSyncTimer()
  for (const entry of chunkAnimations) entry.animation.cancel()
  chunkAnimations.length = 0
}

const elapsedNow = () =>
  wordState === 'play' ? anchorElapsed + (performance.now() - anchorPerf) * wordRate : anchorElapsed

const addChunkAnimations = (els: Element[], chunks: Chunk[], track: number) => {
  const base = lineStartMs.value
  const count = Math.min(els.length, chunks.length)
  for (let i = 0; i < count; i++) {
    const el = els[i] as HTMLElement
    const chunk = chunks[i]
    const duration = Math.max(1, chunk.end - chunk.start)
    const effect = new KeyframeEffect(
      el,
      [{ backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%' }],
      { duration, easing: 'linear', fill: 'both' }
    )
    const animation = new Animation(effect, document.timeline)
    animation.playbackRate = wordRate
    animation.pause()
    animation.currentTime = 0
    // 统一换算成行内时间：currentTime 的 0 点是片自己的 start
    chunkAnimations.push({ animation, start: chunk.start - base, duration, track })
  }
}

const buildChunkAnimations = () => {
  cancelChunkAnimations()
  if (!splitMode.value) return
  const lyricEls = lineRef.value ? Array.from(lineRef.value.querySelectorAll('span')) : []
  const transEls = translationRef.value
    ? Array.from(translationRef.value.querySelectorAll('span'))
    : []
  addChunkAnimations(lyricEls, lyricChunks.value, 0)
  addChunkAnimations(transEls, translationChunks.value, 1)
}

/**
 * 把所有时间片对齐到 elapsed（相对行首的毫秒数）。
 * 每条轨道（歌词 / 翻译）只有「正在唱」的那一片会 play()，其余要么停在 0%，
 * 要么停在 100%；片与片之间的空档没有任何动画在跑。
 *
 * ChunkAnimation.start 已换算成行内时间，animation.currentTime 的 0 点则是
 * 该片自己的 start，所以写 currentTime 时要用 elapsed - start 并夹到片长。
 */
const applyChunkState = (elapsed: number, playing: boolean) => {
  // 数据理想情况下首尾相接；万一同一轨道内时间重叠，只让最后开始的那一片当「正在唱」
  const active = new Map<number, number>()
  for (let i = 0; i < chunkAnimations.length; i++) {
    const { track, start, duration } = chunkAnimations[i]
    if (elapsed >= start && elapsed < start + duration) active.set(track, i)
  }

  for (let i = 0; i < chunkAnimations.length; i++) {
    const { animation, track, start, duration } = chunkAnimations[i]
    const target = Math.min(Math.max(elapsed - start, 0), duration)

    if (active.get(track) === i && playing) {
      animation.currentTime = target
      if (animation.playState !== 'running') animation.play()
    } else {
      if (animation.playState === 'running') animation.pause()
      // 只在进度确实变化时写 currentTime，避免触碰静止的片
      if (Math.abs(Number(animation.currentTime ?? 0) - target) > 0.5) {
        animation.currentTime = target
      }
    }
  }
}

const scheduleNextChunk = () => {
  clearSyncTimer()
  if (wordState !== 'play' || !chunkAnimations.length) return
  const elapsed = elapsedNow()
  // 取所有轨道里最早开始的下一片：数组里歌词片在前、翻译片在后，
  // 只找第一个 future 会漏掉翻译轨道更早的起点
  let next: ChunkAnimation | null = null
  for (const entry of chunkAnimations) {
    if (entry.start > elapsed && (!next || entry.start < next.start)) next = entry
  }
  if (!next) return
  const delay = Math.max(0, (next.start - elapsed) / wordRate)
  syncTimer = setTimeout(() => {
    syncTimer = null
    if (wordState !== 'play') return
    applyChunkState(elapsedNow(), true)
    scheduleNextChunk()
  }, delay)
}

/** 重新按当前 DOM 构建动画，并立即对齐到最新进度 */
const rebuildChunkAnimations = () => {
  buildChunkAnimations()
  if (!chunkAnimations.length) return
  applyChunkState(elapsedNow(), wordState === 'play')
  scheduleNextChunk()
}

// 当前行变化 / 歌词替换 / 翻译切换都会重建 span，动画要跟着重建
watch(
  [splitMode, () => props.item, translation],
  () => {
    if (!props.perWord) return
    if (!splitMode.value) {
      cancelChunkAnimations()
      return
    }
    rebuildChunkAnimations()
  },
  { flush: 'post' }
)

// ── 旧版整行动画（桌面歌词窗口） ──────────────────────────────
const buildWordKeyFrame = (info: word[], spanWidths: number[]) => {
  const start = info[0].start || props.item.start * 1000
  const end = Math.min(info.at(-1)?.end || 0, props.item.end * 1000) || props.item.end * 1000
  const duration = Math.max(end - start, 1)
  let curWidth = 0
  const totalWidth = spanWidths.reduce((acc, cur) => acc + cur, 0)
  if (!totalWidth) return null

  const keyframes = info.map((font, index) => {
    const _start = font.start
    const offset = Math.min(Math.max(0, (_start - start) / duration), 1)
    const result = { backgroundPosition: `${100 - (100 * curWidth) / totalWidth}% 0%`, offset }
    curWidth += spanWidths.length ? spanWidths[index] || 0 : 0
    return result
  })

  for (let i = 1; i < keyframes.length; i++) {
    if (keyframes[i].offset < keyframes[i - 1].offset) {
      keyframes[i].offset = keyframes[i - 1].offset
    }
  }
  keyframes.push({ backgroundPosition: '0% 0%', offset: 1 })
  return { duration, keyframes, start }
}

const buildWordAnimation = (dom: HTMLElement, info: word[], offsetWidths: number[]) => {
  const result = buildWordKeyFrame(info, offsetWidths)
  if (!result) return null

  const span = dom.querySelector('span')
  const effect = new KeyframeEffect(span, result.keyframes, {
    duration: result.duration,
    easing: 'linear',
    fill: 'forwards'
  })
  const an = new Animation(effect, document.timeline)
  an.playbackRate = props.playbackRate
  return an
}

const buildScrollKeyFrame = (dom: HTMLElement, info: word[] | undefined, spanWidths: number[]) => {
  const span = dom.querySelector('span')!
  const totalWidth = span.offsetWidth
  const containerWidth = dom.offsetWidth
  const scrollWidth = totalWidth - containerWidth
  if (scrollWidth <= 0) return null

  const keyframes = [{ transform: `translateX(0)`, offset: 0 }]

  const start = props.item.start * 1000
  const end = props.item.end * 1000
  const duration = end - start
  let curWidth = 0

  if (info) {
    // 滚动逻辑是：行宽度的前面 1/2 不滚动，滚动超出长度的部分，行宽度的后面 1/2 不滚动
    for (let i = 0; i < info.length; i++) {
      curWidth += spanWidths[i]
      if (curWidth <= containerWidth / 2) {
        continue
      } else {
        const sWidth = Math.min(curWidth - containerWidth / 2, scrollWidth)
        const offset = Math.max(Math.min((info[i].end - start) / duration, 1), 0)
        keyframes.push({
          transform: `translateX(${-sWidth}px)`,
          offset
        })
        if (curWidth - containerWidth / 2 > scrollWidth) break
      }
    }
    keyframes.push({
      transform: `translateX(${-scrollWidth}px)`,
      offset: 1
    })
  } else {
    const p1 = containerWidth / 2 / totalWidth
    const p2 = scrollWidth / totalWidth
    const _key = [
      { transform: `translateX(0)`, offset: p1 },
      { transform: `translateX(${-scrollWidth}px)`, offset: p1 + p2 },
      { transform: `translateX(${-scrollWidth}px)`, offset: 1 }
    ]
    keyframes.push(..._key)
  }

  return { keyframes, duration }
}

const buildScrollAnimation = (
  dom: HTMLElement,
  info: word[] | undefined,
  offsetWidths: number[]
) => {
  const result = buildScrollKeyFrame(dom, info, offsetWidths)
  if (!result) return null
  const effect = new KeyframeEffect(dom, result.keyframes, {
    duration: result.duration,
    easing: 'linear',
    fill: 'forwards'
  })
  const an = new Animation(effect, document.timeline)
  an.playbackRate = props.playbackRate
  return an
}

/**
 * 创建歌词动画，包括：逐片歌词动画、桌面歌词mini模式下的滚动动画
 * @param type all在全新创建时使用，translation在切换翻译模式时使用
 */
const createAnimations = async (type: 'all' | 'translation' = 'all') => {
  if (props.perWord) {
    // 只有当前行会拆成逐片 span，其余行没有可创建的动画
    if (splitMode.value) rebuildChunkAnimations()
    await new Promise(requestAnimationFrame)
    return
  }

  const lst: lyricType[] = []
  if (type === 'all') {
    lst.push('lyric')
  }
  if (translation.value) lst.push('translation')

  const map = {
    lyric: { dom: lineRef.value, info: props.item.lyric.info },
    translation: { dom: translationRef.value, info: translation.value?.info }
  }

  for (const l of lst) {
    const item = map[l]
    if (!item.dom) continue
    let spanWidths: number[] = []

    if (item.info) {
      const words = item.info.map((w) => w.word)
      spanWidths = measureWords(words, props.lyricFont, props.lyricFontSize)
      animations[l] = buildWordAnimation(item.dom, item.info, spanWidths)
    }

    if (props.isMini) {
      const an = buildScrollAnimation(item.dom, item.info, spanWidths)
      scrollAnimations[l] = an
    }
    await new Promise(requestAnimationFrame)
  }
}

/**
 * 由父组件调用，用于修改当前动画的 currentTime。
 * @param timeMs 已经包含 offset 修正的歌曲绝对播放进度 (毫秒)。
 */
const updateCurrentTime = (timeMs: number) => {
  if (props.idx !== props.currentIndex) return

  if (props.perWord) {
    anchorElapsed = Math.max(0, timeMs - lineStartMs.value)
    anchorPerf = performance.now()
    applyChunkState(anchorElapsed, wordState === 'play')
    scheduleNextChunk()
    return
  }

  const anList = [
    animations.lyric,
    animations.translation,
    scrollAnimations.lyric,
    scrollAnimations.translation
  ]

  const lineStart = props.item.start * 1000
  const timeOffset = timeMs - lineStart

  anList.forEach((an) => {
    if (an) an.currentTime = timeOffset
  })
}

/**
 * 相对调整 currentTime：由父组件调用，用于处理歌词 offset 变化时的动画进度
 * @param deltaMs offset的新旧差值(毫秒)
 */
const adjustCurrentTimeByDelta = (deltaMs: number) => {
  if (props.idx !== props.currentIndex) return

  if (props.perWord) {
    anchorElapsed = Math.max(0, elapsedNow() + deltaMs)
    anchorPerf = performance.now()
    applyChunkState(anchorElapsed, wordState === 'play')
    scheduleNextChunk()
    return
  }

  const anList = [
    animations.lyric,
    animations.translation,
    scrollAnimations.lyric,
    scrollAnimations.translation
  ]

  anList.forEach((an) => {
    if (an) an.currentTime = Number(an.currentTime) + deltaMs
  })
}

const clearAnimation = (clearAll = true) => {
  if (props.perWord) {
    if (clearAll) cancelChunkAnimations()
    return
  }

  animations.translation?.cancel()
  animations.translation = null
  scrollAnimations.translation?.cancel()
  scrollAnimations.translation = null

  if (clearAll) {
    animations.lyric?.cancel()
    animations.lyric = null
    scrollAnimations.lyric?.cancel()
    scrollAnimations.lyric = null
  }
}

/**
 * 动画状态更新方法：由父组件调用，用于修改动画的状态。
 * @param state 待修改的动画状态
 */
const updatePlayStatus = (state: AnimationStatus) => {
  if (props.perWord) {
    const elapsed = elapsedNow()
    clearSyncTimer()
    wordState = state

    if (state === 'play') {
      anchorElapsed = Math.max(0, elapsed)
      anchorPerf = performance.now()
      applyChunkState(anchorElapsed, true)
      scheduleNextChunk()
    } else if (state === 'pause') {
      anchorElapsed = Math.max(0, elapsed)
      anchorPerf = performance.now()
      applyChunkState(anchorElapsed, false)
    } else if (state === 'finish') {
      anchorElapsed = Number.MAX_SAFE_INTEGER
      anchorPerf = performance.now()
      applyChunkState(anchorElapsed, false)
    } else {
      anchorElapsed = 0
      anchorPerf = performance.now()
      applyChunkState(0, false)
    }
    return
  }

  const anList = [
    animations.lyric,
    animations.translation,
    scrollAnimations.lyric,
    scrollAnimations.translation
  ]

  const action = animationActionMap[state]

  for (const an of anList) {
    if (an) action(an)
  }
}

const updatePlaybackRate = (rate: number) => {
  if (props.perWord) {
    const elapsed = elapsedNow()
    wordRate = rate
    anchorElapsed = Math.max(0, elapsed)
    anchorPerf = performance.now()
    for (const entry of chunkAnimations) entry.animation.playbackRate = rate
    applyChunkState(anchorElapsed, wordState === 'play')
    scheduleNextChunk()
    return
  }

  const anList = [
    animations.lyric,
    animations.translation,
    scrollAnimations.lyric,
    scrollAnimations.translation
  ]

  for (const an of anList) {
    if (an) an.playbackRate = rate
  }
}

onBeforeUnmount(() => {
  cancelChunkAnimations()
  clearAnimation()
})

defineExpose({
  createAnimations,
  clearAnimation,
  updateCurrentTime,
  updatePlayStatus,
  updatePlaybackRate,
  adjustCurrentTimeByDelta
})
</script>
