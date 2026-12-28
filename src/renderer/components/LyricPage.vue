<template>
  <transition name="slide-fade">
    <div v-if="!noLyric" class="lyric-wrapper" :class="{ 'use-mask': useMask }">
      <div v-show="hover" class="offset">
        <button-icon title="提前0.5s" @click="setOffset(lyricOffset - 0.5)">
          <svg-icon icon-class="back5s" />
        </button-icon>
        <button-icon class="recovery" :title="offsetText" @click="setOffset(0)">
          <svg-icon icon-class="recovery" />
        </button-icon>
        <button-icon title="延迟0.5s" @click="setOffset(lyricOffset + 0.5)">
          <svg-icon icon-class="forward5s" />
        </button-icon>
      </div>
      <div
        class="main-lyric-container"
        :class="{ 'is-zoom': isZoom, 'line-mode': lineMode }"
        @wheel="handleWheel"
      >
        <div
          v-for="(lyric, index) in lyrics"
          :id="`lyric${index}`"
          :key="index"
          class="lyric"
          :class="{ active: index === highlight }"
          @click="seek = lyric.start - lyricOffset"
        >
          <LyricLine
            ref="lyricRefs"
            :item="lyric"
            :idx="index"
            :current-index="currentIndex"
            :translation-mode="nTranslationMode"
            :playing="playing"
            :is-word-by-word="!lineMode"
            :playback-rate="playbackRate"
            :lyric-font="fontFamily || 'system-ui'"
            :lyric-font-size="nFontSize"
            :per-word="true"
          />
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { usePlayerStore } from '../store/player'
import { useLyricStore } from '../store/lyric'
import { useNormalStateStore } from '../store/state'
import { usePlayerThemeStore } from '../store/playerTheme'
import ButtonIcon from './ButtonIcon.vue'
import SvgIcon from './SvgIcon.vue'
import LyricLine from './LyricLine.vue'

const props = defineProps({
  hover: { type: Boolean, default: false },
  textAlign: { type: String, default: 'left' },
  unplayColor: { type: String, default: 'var(--color-wbw-text-unplay)' },
  containerWidth: { type: String, default: 'calc(min(50vh, 33.33vw))' },
  offsetPadding: { type: String, default: '2vw' },
  margin: { type: String, default: '40vh' },
  containerMargin: { type: String, default: '0 auto' }
})

const playerStore = usePlayerStore()
const lyricStore = useLyricStore()
const {
  noLyric,
  setSeek,
  lyrics,
  playing,
  currentIndex,
  playbackRate,
  seek,
  lyricOffset,
  progress
} = storeToRefs(playerStore)

const stateStore = useNormalStateStore()
const { showToast } = stateStore

const playerThemeStore = usePlayerThemeStore()
const { themes } = storeToRefs(playerThemeStore)

const sense = computed(() => {
  const theme = themes.value.Classic[0].theme
  const result = theme.senses.Classic
  return result
})
const fontFamily = computed(() => sense.value.lyric.font)
const nFontSize = computed(() => sense.value.lyric.fontSize)
const isNWordByWord = computed(() => sense.value.lyric.wbw)
const nTranslationMode = computed(() => sense.value.lyric.translation)
const useMask = computed(() => sense.value.lyric.mask)
const isZoom = computed(() => sense.value.lyric.zoom)

const lineMode = computed(() => {
  return !isNWordByWord.value || lyrics.value.every((line) => !line.lyric?.info)
})

const highlight = computed(() => Math.min(currentIndex.value, lyrics.value.length - 1))

const transformOrigin = computed(() => `center ${props.textAlign}`)
const lyricRefs = ref<InstanceType<typeof LyricLine>[]>([])
const isWheeling = ref(false)
let scrollingTimer: any = null

const offsetText = computed(() => {
  if (lyricOffset.value === 0) return '未调整'
  if (lyricOffset.value > 0) return `延后${lyricOffset.value}s`
  return `提前${Math.abs(lyricOffset.value)}s`
})

const setOffset = (offset: number) => {
  lyricStore.setOffset(offset)
  showToast(`歌词偏移: ${offset > 0 ? '延后' : '提前'}${Math.abs(offset)}s`)
}

/**
 * 初始化当前行的动画。
 *
 * perWord 模式下只有当前行会拆成逐片 span，其余行没有动画可建。旧实现按
 * 「每行都建动画」设计，会遍历所有行并用 50ms 分批错峰，当前行要等 O(行数) 帧
 * 才能轮到；这里只处理当前行。
 *
 * 注意：歌词页固定以 perWord 渲染（见模板）。如果以后要支持整行模式，需要让
 * LyricLine 在成为当前行时自行 createAnimations，或恢复这里的按行遍历。
 */
const scheduleAnimation = async (type: 'all' | 'translation' = 'all') => {
  const instance = lyricRefs.value?.[highlight.value]
  if (!instance) return

  await instance.createAnimations(type)

  const currentTime = (seek.value + lyricOffset.value) * 1000
  instance.updateCurrentTime(currentTime)

  let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'
  if (currentTime >= (lyrics.value[highlight.value]?.end || 0) * 1000) op = 'finish'
  instance.updatePlayStatus(op)
}

const clearAnimations = (clearAll = true) => {
  lyricRefs.value.forEach((instance) => {
    instance.clearAnimation(clearAll)
  })
}

const handleWheel = () => {
  clearTimeout(scrollingTimer)

  if (!isWheeling.value) isWheeling.value = true
  const idx = Math.max(0, highlight.value)

  scrollingTimer = setTimeout(
    () => {
      isWheeling.value = false
      const idx = Math.max(0, highlight.value)
      const line = document.getElementById(`lyric${idx}`)
      line?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    },
    playing.value
      ? Math.min(300, (lyrics.value[idx]?.end - lyrics.value[idx]?.start) * 1000 * 0.4)
      : 1500
  )
}

watch(setSeek, (value) => {
  if (!value) return
  const instance = lyricRefs.value[highlight.value]
  const currentTime = (seek.value + lyricOffset.value) * 1000
  instance?.updateCurrentTime(currentTime)
  let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'
  if (currentTime >= (lyrics.value[highlight.value]?.end || 0) * 1000) op = 'finish'
  instance?.updatePlayStatus(op)
})

watch(playing, (value) => {
  const instance = lyricRefs.value[highlight.value]
  if (!instance) return
  const currentTime = (seek.value + lyricOffset.value) * 1000
  let op: 'play' | 'pause' | 'finish' | 'reset' = value ? 'play' : 'pause'

  const lrc = lyrics.value[highlight.value]
  if (!lrc) return
  const end = lrc.lyric.info?.at(-1)?.end ?? lrc.end * 1000

  if (currentTime >= end) op = 'finish'
  instance.updatePlayStatus(op)
})

watch(playbackRate, (value) => {
  lyricRefs.value?.forEach((instance) => {
    instance.updatePlaybackRate(value)
  })
})

watch(lyrics, async () => {
  clearAnimations()
  await nextTick()
  scheduleAnimation()
})

watch(nTranslationMode, async () => {
  clearAnimations(false)
  await nextTick()
  scheduleAnimation('translation')
  const idx = Math.max(0, highlight.value)
  const el = document.getElementById(`lyric${idx}`)
  el?.scrollIntoView({ behavior: 'instant', block: 'center' })
})

// 用户切换「逐字高亮」后重建（歌词本身变化由 watch(lyrics) 负责）
watch(isNWordByWord, async () => {
  clearAnimations()
  await nextTick()
  scheduleAnimation()
})

watch(
  () => [progress.value, lyricOffset.value, highlight.value],
  async (value, oldValue) => {
    await nextTick()
    if (!lyricRefs.value.length) return
    if ((oldValue && value[2] !== oldValue[2]) || !oldValue) {
      if (!isWheeling.value) {
        const idx = Math.max(0, value[2])
        const el = document.getElementById(`lyric${idx}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }

      const old = !oldValue ? -1 : oldValue[2]
      const start = Math.min(old, value[2])
      const end = Math.max(old, value[2]) + 1

      for (let i = start; i < end; i++) {
        if (i < value[2]) {
          const instance = lyricRefs.value[i]
          instance?.updatePlayStatus('finish')
        } else if (i === value[2]) {
          const instance = lyricRefs.value[i]
          const currentTime = (seek.value + value[1]) * 1000
          instance?.updateCurrentTime(currentTime)
          let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'

          const lrc = lyrics.value[i]
          const end = lrc?.lyric.info ? lrc.lyric.info.at(-1)!.end : (lrc?.end || 0) * 1000

          if (currentTime >= end) op = 'finish'
          instance?.updatePlayStatus(op)
        } else {
          const instance = lyricRefs.value[i]
          instance?.updatePlayStatus('reset')
        }
      }
    } else if (oldValue && value[0] !== oldValue[0]) {
      const instance = lyricRefs.value[highlight.value]
      const currentTime = (seek.value + lyricOffset.value) * 1000
      instance?.updateCurrentTime(currentTime)
      let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'
      if (currentTime >= (lyrics.value[highlight.value]?.end || 0) * 1000) op = 'finish'
      instance?.updatePlayStatus(op)
    } else if (oldValue && value[1] !== oldValue[1]) {
      const instance = lyricRefs.value[highlight.value]
      const deltaTime = (value[1] - oldValue[1]) * 1000
      instance?.adjustCurrentTimeByDelta(deltaTime)
      let op: 'play' | 'pause' | 'finish' | 'reset' = playing.value ? 'play' : 'pause'
      const currentTime = (value[1] + seek.value) * 1000
      if (currentTime >= (lyrics.value[highlight.value]?.end || 0) * 1000) op = 'finish'
      instance?.updatePlayStatus(op)
    }
  },
  { immediate: true }
)

onMounted(async () => {
  const idx = Math.max(0, highlight.value)
  const el = document.getElementById(`lyric${idx}`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  scheduleAnimation()
})

onBeforeUnmount(() => {
  clearAnimations()
  lyricRefs.value = []
})
</script>

<style scoped lang="scss">
.lyric-wrapper {
  position: relative;
  height: 100%;
  width: 100%;
  overflow: hidden;
  contain: strict;
}

.use-mask {
  mask-image: linear-gradient(to bottom, transparent, black 25%, black 75%, transparent);
  -webkit-mask-image: linear-gradient(to bottom, transparent, black 25%, black 75%, transparent);
}

.offset {
  position: absolute;
  background-color: rgba(0, 0, 0, 0.05);
  padding: 10px 6px;
  top: 50%;
  right: v-bind(offsetPadding);
  border-radius: 8px;
  transform: translate(0, -50%);
  z-index: 1;
  contain: content;

  .button-icon {
    margin: unset;
  }

  .recovery {
    margin: 10px 0;
  }
}

.main-lyric-container {
  height: 100%;
  width: v-bind(containerWidth);
  display: flex;
  flex-direction: column;
  overflow-y: scroll;
  scrollbar-width: none;
  position: relative;
  margin: v-bind(containerMargin);
  contain: strict;

  &::-webkit-scrollbar {
    width: 0px;
  }

  :deep(.lyric) {
    border-radius: 12px;
    margin: 2px 0;
    user-select: none;
    padding: 12px;
    font-weight: 600;
    font-family: v-bind('fontFamily || "inherit"');

    &:hover {
      background: var(--color-secondary-bg-for-transparent);
    }

    // 逐片填充由 WAAPI 改 background-size 完成：当前行拆成逐片 span，
    // 只有「正在唱的那一片」在动。非当前行强制归零。
    &:not(.active) {
      .lyric-line span,
      .translation span {
        background-size: 0% 100% !important;
      }
    }

    .lyric-line {
      text-align: v-bind(textAlign);
      transform-origin: v-bind(transformOrigin);

      transform: scale(0.95);
      transition: transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
      span {
        font-size: v-bind('`${nFontSize}px`');
        // 底色 = 未唱色；上层 = 已唱色，宽度由动画从 0% 推到 100%
        background-color: v-bind('`${unplayColor}`');
        background-image: linear-gradient(
          to right,
          var(--color-wbw-text-played) 0%,
          var(--color-wbw-text-played) 100%
        );
        background-repeat: no-repeat;
        background-position: 0 0;
        background-size: 0% 100%;
        background-clip: text;
        -webkit-background-clip: text;
        color: transparent;
        overflow-wrap: break-word;
        transition: font-size 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
      }
    }

    .translation {
      text-align: v-bind(textAlign);
      transform-origin: v-bind(transformOrigin);

      transform: scale(0.95);
      span {
        font-size: v-bind('`${nFontSize - 2}px`');
        background-color: v-bind('`${unplayColor}`');
        background-image: linear-gradient(
          to right,
          var(--color-wbw-text) 0%,
          var(--color-wbw-text) 100%
        );
        background-repeat: no-repeat;
        background-position: 0 0;
        background-size: 0% 100%;
        background-clip: text;
        -webkit-background-clip: text;
        color: transparent;
        overflow-wrap: break-word;
        transition: font-size 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
      }
    }
  }

  :deep(.lyric:first-of-type) {
    margin-top: v-bind(margin) !important;
  }

  :deep(.lyric:last-child) {
    margin-bottom: v-bind(margin);
  }
}

.main-lyric-container.is-zoom {
  :deep(.lyric.active) {
    .lyric-line {
      transform: scale(1);
    }
  }
}

.main-lyric-container.line-mode {
  :deep(.lyric.active) {
    .lyric-line span,
    .translation span {
      color: var(--color-wbw-text-played);
    }
  }
  :deep(.lyric) {
    .lyric-line span,
    .translation span {
      transition: all 0.4s;
    }
  }
}

.slide-fade-enter-active {
  transition: all 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94);
}

.slide-fade-leave-active {
  transition: all 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94);
}

.slide-fade-enter-from,
.slide-fade-leave-to {
  opacity: 0;
}
</style>
