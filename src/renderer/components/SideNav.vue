<template>
  <div class="side-nav">
    <button-icon
      v-if="enableLibrary"
      :class="{ active: isCurrentRoute('/') }"
      :data-tip="`${$t('nav.home')}`"
      @click="handleRoute('/')"
    >
      <svg-icon class="icon" icon-class="logo" />
    </button-icon>
    <button-icon
      v-if="enableLibrary"
      :class="{ active: isCurrentRoute('/explore') }"
      :data-tip="`${$t('nav.explore')}`"
      @click="handleRoute('/explore')"
    >
      <svg-icon class="icon" icon-class="explore" style="transform: scale(1.4)" />
    </button-icon>
    <button-icon
      v-if="enableLibrary"
      :class="{ active: isCurrentRoute('/library') }"
      :data-tip="`${$t('nav.library')}`"
      @click="handleRoute('/library')"
    >
      <svg-icon class="icon" icon-class="library" />
    </button-icon>
    <button-icon
      v-if="enableStream"
      :class="{ active: isCurrentRoute('/stream') }"
      :data-tip="`${$t('nav.stream')}`"
      @click="handleRoute('/stream')"
    >
      <svg-icon class="icon" icon-class="stream-icon" style="transform: scale(0.9)"></svg-icon>
    </button-icon>
    <button-icon
      v-if="isElectron && enableLocal"
      :class="{ active: isCurrentRoute('/localMusic') }"
      :data-tip="`${$t('nav.localMusic')}`"
      @click="handleRoute('/localMusic')"
    >
      <svg-icon class="icon" icon-class="local-music" />
    </button-icon>
    <button-icon
      v-if="isElectron"
      class="download-nav"
      :class="{ active: isCurrentRoute('/downloads') }"
      :data-tip="$t('downloads.title')"
      :aria-label="$t('downloads.title')"
      @click="handleRoute('/downloads')"
    >
      <svg-icon class="icon" icon-class="download" />
      <span v-if="downloads.activeCount" class="queue-count">{{
        downloads.activeCount > 99 ? '99+' : downloads.activeCount
      }}</span>
    </button-icon>
    <button-icon
      :class="{ active: isCurrentRoute('/settings') }"
      :data-tip="`${$t('nav.settings')}`"
      @click="handleRoute('/settings')"
    >
      <svg-icon class="icon" icon-class="settings" style="transform: scale(0.9)" />
    </button-icon>
  </div>
</template>

<script setup lang="ts">
import ButtonIcon from './ButtonIcon.vue'
import SvgIcon from './SvgIcon.vue'
import { useRoute, useRouter } from 'vue-router'
import { usePluginMusic } from '../store/pluginMusic'
import { useDownloadsStore } from '../store/downloads'
import { storeToRefs } from 'pinia'

const pluginStore = usePluginMusic()
const downloads = useDownloadsStore()
const { enableLibrary, enableStream, enableLocal } = storeToRefs(pluginStore)

const router = useRouter()
const route: any = useRoute()

const handleRoute = (path: string): void => {
  router.push(path)
}

const isElectron = window.env?.isElectron || false

const isCurrentRoute = (path: string): boolean => {
  return path === route.path
}
</script>

<style scoped lang="scss">
.side-nav {
  position: fixed;
  top: 50%;
  left: 20px;
  padding: 15px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  text-transform: uppercase;
  user-select: none;
  -webkit-app-region: drag;
  z-index: 15;
  background-color: var(--color-secondary-bg);
  border-radius: 12px;
  transform: translate(0, -50%);
  button {
    height: 40px;
    width: 60px;
    padding: 0;
    margin: 15px 0;
    -webkit-app-region: no-drag;
    font-weight: 700;
    text-decoration: none;
    border-radius: 8px;
    background-color: var(--color-secondary-bg);
    transition: all 0.3s ease-in;
    -webkit-user-drag: none;
    position: relative;
    .svg-icon {
      width: 100px;
      height: 40px;
      transition: color 0.2s ease-in;
    }
    .icon {
      width: 26px;
      height: 26px;
    }
    &:hover {
      background: var(--color-primary);
      .icon {
        color: white;
      }
    }
    &:active {
      transform: scale(0.92);
      transition: 0.2s;
    }
  }
  button::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 0;
    border: 8px solid transparent;
    border-right-color: rgb(from var(--color-primary) r g b / 60%);
    transform: translate(60px, -50%);
    z-index: 1;
  }
  button::after {
    content: attr(data-tip);
    background-color: rgb(from var(--color-primary) r g b / 60%);
    color: white;
    position: absolute;
    top: 50%;
    left: 0;
    width: auto;
    height: 40px;
    padding: 0 16px;
    border-radius: 6px;
    white-space: nowrap;
    line-height: 40px;
    font-size: 16px;
    transform: translate(76px, -50%);
  }
  button::after,
  button::before {
    display: none;
  }
  button:hover:after,
  button:hover::before {
    display: block;
  }
  button.active {
    background: var(--color-primary);
    color: white;
    transition: background 0.2s ease-in;
    .icon {
      color: white;
    }
  }
  .queue-count {
    position: absolute;
    top: -3px;
    right: -2px;
    min-width: 12px;
    padding: 0 3px;
    border-radius: 9px;
    background: var(--color-primary);
    color: white;
    box-shadow: 0 0 0 2px var(--color-secondary-bg);
    font-size: 11px;
    line-height: 18px;
  }
}

/*
 * 低分辨率屏幕（issue #432：1024×600 / 800×480）：
 * 导航栏是「垂直居中 + 固定图标间距」，窗口太矮时会顶到顶部搜索栏、
 * 底部设置按钮又会被播放条盖住。这里在矮窗口下压缩间距，保证整条导航可用。
 */
@media (max-height: 660px) {
  .side-nav {
    padding: 8px;

    button {
      margin: clamp(2px, calc((100vh - 440px) / 14), 6px) 0;
    }
  }
}
</style>
