<template>
  <div ref="container" class="subtitle" dir="auto">
    <span ref="caption">{{ text }}</span>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useOsdLyricStore } from '../store/osdLyric'

const props = defineProps<{ text: string }>()
const { font, fontSize, playedLrcColor, textShadow } = storeToRefs(useOsdLyricStore())
const container = ref<HTMLElement>()
const caption = ref<HTMLElement>()

// 只在字幕和可用空间变化时测量。优先保留设置字号，长句折行后按需缩小。
function fitText() {
  const box = container.value
  const line = caption.value
  if (!box || !line || !props.text || !box.clientHeight) return
  let high = fontSize.value
  let low = Math.min(10, high)
  const fits = (size: number) => {
    line.style.fontSize = size + 'px'
    return line.scrollHeight <= box.clientHeight && line.scrollWidth <= box.clientWidth
  }
  if (fits(high)) return
  while (low < high) {
    const size = Math.ceil((low + high) / 2)
    if (fits(size)) low = size
    else high = size - 1
  }
  line.style.fontSize = low + 'px'
}

const observer = new ResizeObserver(fitText)
onMounted(() => {
  if (container.value) observer.observe(container.value)
  fitText()
})
watch([() => props.text, fontSize, font], fitText, { flush: 'post' })
onBeforeUnmount(() => observer.disconnect())
</script>

<style scoped lang="scss">
.subtitle {
  height: calc(100vh - 64px);
  display: flex;
  align-items: safe center;
  overflow: auto;
  scrollbar-width: none;
  user-select: none;
  -webkit-app-region: no-drag;

  span {
    width: 100%;
    min-width: 0;
    font-family: v-bind('font || "system-ui"');
    font-weight: 600;
    line-height: 1.3;
    white-space: pre-line;
    overflow-wrap: anywhere;
    text-align: center;
    text-wrap: balance;
    color: v-bind(playedLrcColor);
    text-shadow:
      0 1px 3px rgba(0, 0, 0, 0.8),
      0 0 2px v-bind(textShadow);
  }
}
</style>
