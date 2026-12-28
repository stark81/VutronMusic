<template>
  <OsdSubtitle v-if="isSubtitle" :text="lyrics[currentIndex]?.lyric.text ?? ''" />
  <div
    v-else
    class="container"
    :class="{
      lineMode,
      mini: type === 'small',
      'one-line': type === 'small' && mode === 'oneLine',
      'two-line': type === 'small' && mode === 'twoLines',
      'word-mode': wordMode
    }"
    :style="containerStyle"
  >
    <div
      v-for="(lyric, index) in lyricToShow"
      :id="`lyric${index}`"
      :key="index"
      class="lyric"
      :class="{
        active: index === highlightIdx,
        played: isLinePlayed(lyric),
        center: lyricToShow.length === 1
      }"
    >
      <LyricLine
        ref="lyricRefs"
        :item="lyric"
        :idx="index"
        :current-index="highlightIdx"
        :translation-mode="translationMode"
        :playing="playing"
        :is-word-by-word="!lineMode"
        :playback-rate="playbackRate"
        :is-mini="isMini"
        :per-word="!isMini"
        :lyric-font="font || 'system-ui'"
        :lyric-font-size="fontSize"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, computed, nextTick } from 'vue'
import { useOsdLyricStore } from '../store/osdLyric'
import LyricLine from './LyricLine.vue'
import OsdSubtitle from './OsdSubtitle.vue'
import { storeToRefs } from 'pinia'
import { lyricLine, statusMap, TranslationMode, word } from '@/types/music.d'

const osdLyricStore = useOsdLyricStore()
const {
  isWordByWord,
  translationMode,
  type,
  fontSize,
  playedLrcColor,
  unplayLrcColor,
  mode,
  font,
  textShadow
} = storeToRefs(osdLyricStore)

const lyricRefs = ref<InstanceType<typeof LyricLine>[]>([])
const playing = ref(false)
const lyrics = ref<lyricLine[]>([])
const isSubtitle = computed(() => !!lyrics.value[0]?.timedSubtitle)
const currentIndex = ref(-1)
const seek = ref(0)
const lyricOffset = ref(0)
const isMini = computed(() => type.value === 'small')
const playbackRate = ref(1.0)

const containerStyle = computed(() => {
  const result: Record<string, any> = {}
  result.overflowY = isMini.value ? 'hidden' : 'scroll'
  result.justifyContent = isMini.value ? 'center' : ''
  result.fontFamily = font.value ?? 'system-ui'
  return result
})

const lyricMap: Record<TranslationMode, TranslationMode> = {
  tlyric: 'tlyric',
  rlyric: 'rlyric',
  none: 'none'
}

const modeKey = computed(() => lyricMap[translationMode.value])

const groupLyric = computed(() => {
  const result: number[][] = []
  if (!isMini.value) return result
  let idx = 0
  while (idx < lyrics.value.length) {
    const line = lyrics.value[idx]
    const trans = line[modeKey.value] as { text: string; info?: word[] } | null
    if (trans) {
      result.push([idx])
      idx++
    } else if (mode.value === 'oneLine') {
      result.push([idx])
      idx++
    } else {
      const nextLine = lyrics.value[idx + 1]
      const nextTrans = nextLine ? (nextLine[modeKey.value] as any) : null
      if (nextLine && !nextTrans) {
        result.push([idx, idx + 1])
        idx += 2
      } else {
        result.push([idx])
        idx++
      }
    }
  }

  if (mode.value === 'twoLines' && result.length > 1) {
    const snapshot = result.map((g) => [...g])
    for (let i = 1; i < result.length; i++) {
      const group = snapshot[i]
      const prevGroup = snapshot[i - 1]
      if (group.length === 1 && prevGroup.length === 2) {
        const ownLine = lyrics.value[group[0]]
        if (ownLine && !ownLine[modeKey.value]) {
          result[i] = [group[0], prevGroup[1]]
        }
      }
    }
  }

  return result
})

const currentGroupIndex = computed(() => {
  if (!isMini.value) return -1
  const idx = groupLyric.value.findIndex((g) => g.includes(highlight.value))
  return Math.max(0, idx)
})

const lyricToShow = computed(() => {
  if (isSubtitle.value) return []
  if (!isMini.value) return lyrics.value
  const groups = groupLyric.value
  const currentGroup = groups[currentGroupIndex.value]
  if (!currentGroup) return []
  if (mode.value === 'oneLine') return currentGroup.map((i) => lyrics.value[i])

  const isLastLineOfGroup = highlight.value === currentGroup[1]
  const nextGroup = groups[currentGroupIndex.value + 1]
  if (isLastLineOfGroup && nextGroup?.length === 2) {
    return [lyrics.value[nextGroup[0]], lyrics.value[currentGroup[1]]]
  }
  return currentGroup.map((i) => lyrics.value[i])
})

const highlightIdx = computed(() => {
  if (!isMini.value) return highlight.value
  const groups = groupLyric.value
  const currentGroup = groups[currentGroupIndex.value]
  if (!currentGroup) return 0
  const indexInGroup = currentGroup.indexOf(highlight.value)
  if (mode.value === 'oneLine') return indexInGroup

  const nextGroup = groups[currentGroupIndex.value + 1]
  if (indexInGroup === 1 && nextGroup?.length === 2) return 1
  return indexInGroup
})

const lineMode = computed(() => {
  return !isWordByWord.value || lyrics.value.every((line) => !line.lyric?.info)
})

/** 非 mini 且逐字模式：只有这种组合走「当前行拆片 + background-size」的新实现 */
const wordMode = computed(() => !isMini.value && !lineMode.value)

const highlight = computed(() => Math.min(currentIndex.value, lyrics.value.length - 1))

// 由于两个窗口数据传输略微有延迟，所以这里加了 50ms 的缓冲，避免歌词高亮有问题
// 《Manta》中间有三句连续的无翻译歌词，不加50ms会导致高亮错误
const currentTimeMs = computed(() => (seek.value + lyricOffset.value) * 1000 + 50)

const isLinePlayed = (line: lyricLine) => {
  if (line === lyrics.value[highlight.value]) return false
  return currentTimeMs.value > line.end * 1000
}

const clearAnimations = (clearAll = true) => {
  lyricRefs.value.forEach((instance) => {
    instance.clearAnimation(clearAll)
  })
}

/**
 * 非 mini 的逐字模式下只有当前行会拆片，其余行没有动画可建；
 * mini 窗口最多两行可见，保留逐行创建（滚动 / 整行动画仍走旧实现）。
 */
const scheduleAnimation = async (type: 'all' | 'translation' = 'all') => {
  if (!lyricRefs.value?.length) return

  if (!isMini.value) {
    const instance = lyricRefs.value[highlightIdx.value]
    if (!instance) return

    await instance.createAnimations(type)
    if (isSubtitle.value || instance !== lyricRefs.value[highlightIdx.value]) return

    const currentTime = (seek.value + lyricOffset.value) * 1000
    instance.updateCurrentTime(currentTime)
    let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'

    const lrc = lyricToShow.value[highlightIdx.value]
    if (!lrc) return
    const end = lrc.lyric.info?.at(-1)?.end ?? lrc.end * 1000

    if (currentTime >= end) op = 'finish'
    instance.updatePlayStatus(op)
    return
  }

  for (let index = 0; index < lyricToShow.value.length; index++) {
    const instance = lyricRefs.value[index]
    if (!instance) continue

    await instance.createAnimations(type)
    if (isSubtitle.value || instance !== lyricRefs.value[index]) return

    if (index === highlightIdx.value) {
      const currentTime = (seek.value + lyricOffset.value) * 1000
      instance.updateCurrentTime(currentTime)
      let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'

      const lrc = lyricToShow.value[index]
      if (!lrc) return
      const end = lrc.lyric.info?.at(-1)?.end ?? lrc.end * 1000

      if (currentTime >= end) op = 'finish'
      instance.updatePlayStatus(op)
    }
  }
}

watch(lyricToShow, async () => {
  clearAnimations()
  await nextTick()
  scheduleAnimation()
})

watch(playing, (value) => {
  if (isSubtitle.value) return
  const instance = lyricRefs.value[highlightIdx.value]
  if (!instance) return
  const currentTime = (seek.value + lyricOffset.value) * 1000
  let op: 'play' | 'pause' | 'finish' | 'reset' = value ? 'play' : 'pause'

  const lrc = lyricToShow.value[highlightIdx.value]
  if (!lrc) return
  const end = lrc.lyric.info?.at(-1)?.end ?? lrc.end * 1000

  if (currentTime >= end) op = 'finish'
  instance.updatePlayStatus(op)
})

watch(isWordByWord, async () => {
  if (isSubtitle.value) return
  const idx = currentIndex.value
  currentIndex.value = -1
  clearAnimations()
  scheduleAnimation()
  await nextTick()
  currentIndex.value = idx
})

watch(translationMode, () => {
  clearAnimations(false)
  scheduleAnimation('translation')
  if (isMini.value) return
  const idx = Math.max(0, highlightIdx.value)
  const el = document.getElementById(`lyric${idx}`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
})

watch(playbackRate, (value) => {
  lyricRefs.value?.forEach((instance) => {
    instance.updatePlaybackRate(value)
  })
})

watch(
  () => [seek.value, lyricOffset.value, highlight.value],
  async (value, oldValue) => {
    await nextTick()
    if (!lyricRefs.value.length) return
    if ((oldValue && value[2] !== oldValue[2]) || !oldValue) {
      if (!isMini.value) {
        const idx = Math.max(0, value[2])
        const el = document.getElementById(`lyric${idx}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }

      const old = !oldValue ? -1 : oldValue[2]
      const start = isMini.value ? 0 : Math.min(old, value[2])
      const end = isMini.value ? lyricRefs.value.length : Math.max(old, value[2]) + 1

      for (let i = start; i < end; i++) {
        const instance = lyricRefs.value[i]
        if (i < highlightIdx.value) {
          instance?.updatePlayStatus('finish')
        } else if (i === highlightIdx.value) {
          const currentTime = (seek.value + value[1]) * 1000
          instance?.updateCurrentTime(currentTime)
          let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'
          if (currentTime >= (lyricToShow.value[i]?.end || 0) * 1000) op = 'finish'
          instance?.updatePlayStatus(op)
        } else {
          instance?.updatePlayStatus('reset')
        }
      }
    } else if (oldValue && value[0] !== oldValue[0]) {
      const instance = lyricRefs.value[highlightIdx.value]
      const currentTime = (seek.value + lyricOffset.value) * 1000
      instance?.updateCurrentTime(currentTime)
      let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'
      if (currentTime >= (lyricToShow.value[highlightIdx.value]?.end || 0) * 1000) op = 'finish'
      instance?.updatePlayStatus(op)
    } else if (oldValue && value[1] !== oldValue[1]) {
      const instance = lyricRefs.value[highlightIdx.value]
      const deltaTime = (value[1] - oldValue[1]) * 1000
      instance?.adjustCurrentTimeByDelta(deltaTime)
      let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'
      const currentTime = (value[1] + seek.value) * 1000
      if (currentTime >= (lyricToShow.value[highlightIdx.value]?.end || 0) * 1000) op = 'finish'
      instance?.updatePlayStatus(op)
    }
  },
  { immediate: true }
)

const handleOsdStatus = (event: any, data: Partial<statusMap>) => {
  if (data.lyrics !== undefined) {
    lyrics.value = data.lyrics
  }

  if (data.playing !== undefined) {
    playing.value = data.playing
  }

  if (data.lyricOffset !== undefined) {
    const [offset, seekValue] = data.lyricOffset
    lyricOffset.value = offset
    seek.value = seekValue
  }

  if (data.line !== undefined) {
    const [lineIndex, seekValue] = data.line
    currentIndex.value = lineIndex
    seek.value = seekValue
  }

  if (data.rate !== undefined) {
    playbackRate.value = data.rate
  }

  if (data.seek !== undefined) {
    seek.value = data.seek
  }

  if (data.setSeek !== undefined) {
    const _data = data.setSeek
    seek.value = 0
    nextTick(() => {
      seek.value = _data
    })
  }
}

window.mainApi?.on('update-osd-status', handleOsdStatus)

const handleVisebilitiyChange = () => {
  if (!document.hidden) {
    window.mainApi?.send('get-seek')
  }
}

onMounted(async () => {
  document.addEventListener('visibilitychange', handleVisebilitiyChange)
  const player = JSON.parse(localStorage.getItem('player') || '{}')
  const _lyrics = JSON.parse(localStorage.getItem('lyric') || '{}')
  playing.value = player?.playing || false
  // 持久化的歌词索引未区分字幕空档，字幕应等待主窗口同步真实进度。
  if (!_lyrics.lyrics || _lyrics.lyrics[0]?.timedSubtitle) return
  lyrics.value = _lyrics.lyrics
  currentIndex.value = _lyrics.currentIndex ?? -1
  if (!lyrics.value.length) {
    lyrics.value[0] = {
      start: 0,
      end: 0,
      lyric: {
        text: `${(player.currentTrack?.artists || player.currentTrack?.ar)?.[0]?.name} - ${player.currentTrack?.name}`
      }
    }
  }
  lyricOffset.value = _lyrics.offset || 0

  scheduleAnimation()

  if (isMini.value) return
  await nextTick()
  const idx = Math.max(0, highlight.value)
  const el = document.getElementById(`lyric${idx}`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', handleVisebilitiyChange)
  window.mainApi?.off('update-osd-status', handleOsdStatus)
})
</script>

<style scoped lang="scss">
.container {
  user-select: none;
  height: calc(100vh - 64px);
  scrollbar-width: none;
  display: flex;
  flex-direction: column;
  -webkit-app-region: no-drag;

  :deep(.lyric) {
    border-radius: 12px;
    user-select: none;
    padding: 2px 0;
    font-weight: 600;

    .lyric-line span {
      font-size: v-bind('`${fontSize}px`');
      transition:
        font-size 0.4s ease,
        background-color 0.2s ease;

      background: linear-gradient(
        to right,
        v-bind('`${playedLrcColor}`') 50%,
        v-bind('`${unplayLrcColor}`') 50%
      );
      background-clip: text;
      color: transparent;
      background-size: 200% 100%;
      background-position: 100% 0%;

      text-shadow: 0 0 2px v-bind('textShadow');

      overflow-wrap: break-word;
      -webkit-text-stroke: 0.05px rgba(46, 46, 46, 0.3);
    }
    .translation span {
      font-size: v-bind('`${fontSize - 4}px`');
      transition:
        font-size 0.4s ease,
        background-color 0.4s ease;
      background: linear-gradient(
        to right,
        v-bind('`${playedLrcColor}`') 50%,
        v-bind('`${unplayLrcColor}`') 50%
      );
      background-clip: text;
      color: transparent;
      background-size: 200% 100%;
      background-position: 100% 0%;

      text-shadow: 0 0 2px v-bind('textShadow');

      overflow-wrap: break-word;
      -webkit-text-stroke: 0.05px rgba(46, 46, 46, 0.3);
    }

    &.played {
      .lyric-line span,
      .translation span {
        background-position: 0% 0% !important;
      }
    }

    &:not(.played):not(.active) {
      .lyric-line span,
      .translation span {
        background-position: 100% 0% !important;
      }
    }
  }
}

.container:not(.mini) {
  text-align: center;
  width: fit-content;
  margin: 0 auto;
  :deep(.lyric:first-of-type) {
    margin-top: 40vh !important;
  }

  :deep(.lyric:last-child) {
    margin-bottom: 40vh;
  }
}

.container.mini {
  white-space: nowrap;
  overflow: hidden;

  :deep(.hidden-measure) {
    padding: 0;
  }

  &.one-line {
    text-align: center;
    width: fit-content;
    margin: 0 auto;
  }

  &.two-line :deep(.lyric:not(.hidden-measure)) {
    &:first-child {
      text-align: left;
    }
    &:last-child {
      text-align: right;
    }
  }

  &.two-line :deep(.lyric.center) {
    text-align: center !important;
  }
}

.container.lineMode {
  :deep(.lyric.played) {
    .lyric-line span {
      background-position: 100% 0% !important;
    }
    .translation span {
      background-position: 100% 0% !important;
    }
  }
  :deep(.lyric.active) {
    .lyric-line span {
      background-position: 0% 0% !important;
    }
    .translation span {
      background-position: 0% 0% !important;
    }
  }
}

// 非 mini 的逐字模式：当前行拆成逐片 span，由 WAAPI 改 background-size 完成扫光。
// 这条必须比上面的基础 span 规则更具体，否则会被 background-size: 200% 压住。
.container.word-mode {
  :deep(.lyric) {
    .lyric-line span,
    .translation span {
      background-color: v-bind('`${unplayLrcColor}`');
      background-image: linear-gradient(
        to right,
        v-bind('`${playedLrcColor}`') 0%,
        v-bind('`${playedLrcColor}`') 100%
      );
      background-repeat: no-repeat;
      background-position: 0 0;
      background-size: 0% 100%;
      background-clip: text;
      -webkit-background-clip: text;
      color: transparent;
    }

    // 桌面歌词的既有语义：已经唱过的行保持整行已唱色
    &.played {
      .lyric-line span,
      .translation span {
        background-size: 100% 100% !important;
      }
    }
  }
}
</style>
