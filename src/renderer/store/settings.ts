import { defineStore } from 'pinia'
import { ref, reactive, watch, toRaw, onMounted } from 'vue'
import DefaultShortcuts from '../utils/shortcuts'
import cloneDeep from 'lodash/cloneDeep'
import { Appearance } from '@/types/music'

type BackgroundEffect = 'none' | 'true' | 'blur' | 'dynamic' | 'customize'
type StandardBackgroundEffect = Exclude<BackgroundEffect, 'customize'>
export type bgType = 'image' | 'video' | 'folder' | 'api'

export const useSettingsStore = defineStore(
  'settings',
  () => {
    const theme = reactive({
      appearance: 'auto' as Appearance,
      colors: [
        { name: 'blue', color: 'rgba(51, 94, 234, 1)', selected: true },
        { name: 'purple', color: 'rgba(136, 84, 208, 1)', selected: false },
        { name: 'orange', color: 'rgba(234, 136, 51, 1)', selected: false },
        { name: 'cyan', color: 'rgba(29, 185, 181, 1)', selected: false },
        { name: 'Customize', color: 'rgba(0, 0, 0, 0)', selected: false }
      ]
    })
    const localMusic = reactive({
      /** @deprecated 已迁移至 pluginMusic.enableLocal，此字段仅保持持久化兼容 */
      enble: true,
      replayGain: false,
      useInnerInfoFirst: false,
      embedCoverArt: 0, // 0: 不嵌入, 1: 内嵌, 2: 歌曲路径下, 3: 两者都嵌入
      embedStyle: 0 // 0: 跳过，1：覆盖
    })
    const general = reactive({
      language: 'zh',
      subTitleDefault: true,
      showTrackTimeOrID: 'time',
      musicQuality: 320000,
      musicLanguage: 'all',
      closeAppOption: 'ask',
      useCustomTitlebar: false,
      preventSuspension: false,
      lyricBackground: 'true' as BackgroundEffect,
      savedBackground: 'true' as StandardBackgroundEffect,
      fadeDuration: 0.5, // 音频淡入淡出时长（秒）
      showBanner: true,
      /** 界面缩放比例（1 = 100%）；低分辨率屏幕可调小，窗口最小尺寸会按比例缩小 */
      uiScale: 1,
      /**
       * Lottie 背景渲染后端：
       * - 'webgl'（默认）：WebGL2，不可用时回退软件渲染
       * - 'webgpu'：优先 WebGPU（实验性），失败逐级回退 WebGL2 → 软件
       * - 'software'：强制 CPU 渲染，兼容性最好但更吃 CPU
       */
      lottieRenderer: 'webgl' as 'webgl' | 'webgpu' | 'software',
      autoUpdate: true,
      jumpToLyricBegin: false,
      trayColor: 0, // 0: 彩色, 1: 白色, 2: 黑色, 3: 跟随系统
      showChorus: true, // 进度条显示副歌时间
      clickToLyric: false, // 点击播放栏打开歌词页
      forceFactor: false,
      /** 音量均衡（ReplayGain），自动平衡不同歌曲间的响度差异 */
      volumeNormalization: true,
      /** 全局每页加载数量，匹配插件内部页大小 */
      pageSize: 1000,
      /** 搜索来源顺序（plugin code 数组） */
      searchOrder: [] as { code: string; name: string }[],
      /** 搜索框最后选中的插件 */
      searchPlugin: ''
    })

    const tray = reactive({
      showLyric: true,
      showControl: true,
      showIcon: true,
      lyricWidth: 192,
      isWordByWord: true,
      playedColor: '#ffff00', // 深色模式高亮颜色
      playedColorLight: '#ffff00', // 浅色模式高亮颜色
      /** Touch Bar 模式：default(控制按钮+歌词) / lyric(纯歌词) / persistent(跨应用常驻) */
      touchBarMode: 'default' as 'default' | 'lyric' | 'persistent',
      /** Touch Bar 常驻歌词（兼容旧配置，与 touchBarMode 同步） */
      persistentTouchBar: false,
      enableExtension: true,
      showTray: true
    })

    const unblockNeteaseMusic = reactive({
      enable: true,
      source: 'bodian, kuwo, kugou, ytdlp, qq, bilibili, pyncmd, migu',
      enableFlac: true,
      orderFirst: true,
      jooxCookie: '',
      qqCookie: ''
    })

    const autoCacheTrack = reactive({
      enable: false,
      path: '',
      sizeLimit: 512 as boolean | number,
      number: 0
    })

    const enableGlobalShortcut = ref(false)

    const shortcuts =
      ref<{ id: string; name: string; shortcut: string; globalShortcut: string }[]>(
        DefaultShortcuts
      )

    const misc = reactive({
      enableAmuseServer: true,
      enableDiscordRichPresence: false,
      lastfm: { enable: false, name: '' },
      proxy: { type: 0, address: '', port: '' },
      realIp: { enable: false, ip: '' },
      showHttpLog: false
    })

    watch(
      () => theme.colors,
      (newValue) => {
        const selectedColor = newValue.find((c) => c.selected)
        document.documentElement.style.setProperty(
          '--color-primary',
          selectedColor ? selectedColor.color : 'rgba(51, 94, 234, 1)'
        )
      },
      {
        deep: true
      }
    )

    watch(
      () => localMusic.embedCoverArt,
      (value) => {
        window.mainApi?.send('setStoreSettings', { embedCoverArt: value })
      }
    )

    watch(
      () => localMusic.embedStyle,
      (value) => {
        window.mainApi?.send('setStoreSettings', { embedStyle: value })
      }
    )

    watch(
      unblockNeteaseMusic,
      (value) => {
        window.mainApi?.send('setStoreSettings', { unblockNeteaseMusic: cloneDeep(toRaw(value)) })
      },
      {
        deep: true
      }
    )

    watch(
      autoCacheTrack,
      async (value) => {
        if (!value.path) {
          await window.mainApi?.invoke('get-cache-path').then((result: string) => {
            value.path = result
          })
        }
        window.mainApi?.send('setStoreSettings', { autoCacheTrack: cloneDeep(toRaw(value)) })
      },
      { deep: true }
    )

    watch(
      () => localMusic.useInnerInfoFirst,
      (newValue) => {
        window.mainApi?.send('setStoreSettings', { innerFirst: newValue })
      }
    )

    watch(
      () => misc.proxy,
      (value) => {
        window.mainApi?.send('setStoreSettings', { proxy: toRaw(value) })
      },
      {
        deep: true
      }
    )

    watch(
      () => !(tray.showControl || tray.showLyric) && tray.showIcon,
      (newValue) => {
        window.mainApi?.send('setStoreSettings', { enableTrayMenu: newValue })
      }
    )

    watch(
      () => tray.showTray,
      (value) => {
        window.mainApi?.send('setStoreSettings', { showTray: value })
      }
    )

    watch(
      () => tray.showLyric,
      (value) => {
        window.mainApi?.send('setStoreSettings', { showLyric: value })
      }
    )

    watch(
      () => tray.showControl,
      (value) => {
        window.mainApi?.send('setStoreSettings', { showControl: value })
      }
    )

    watch(
      () => tray.lyricWidth,
      (value) => {
        window.mainApi?.send('setStoreSettings', { lyricWidth: value })
      }
    )

    watch(
      () => tray.showIcon,
      (value) => {
        window.mainApi?.send('setStoreSettings', { showIcon: value })
      }
    )

    watch(
      () => tray.isWordByWord,
      (value) => {
        window.mainApi?.send('setStoreSettings', { isWordByWord: value })
      }
    )

    watch(
      () => tray.playedColor,
      (value) => {
        window.mainApi?.send('setStoreSettings', { playedColor: value })
      }
    )

    watch(
      () => tray.playedColorLight,
      (value) => {
        window.mainApi?.send('setStoreSettings', { playedColorLight: value })
      }
    )

    watch(
      () => tray.touchBarMode,
      (value) => {
        tray.persistentTouchBar = value === 'persistent'
        window.mainApi?.send('setStoreSettings', {
          touchBarMode: value,
          persistentTouchBar: tray.persistentTouchBar
        })
      }
    )

    watch(
      () => tray.persistentTouchBar,
      (value) => {
        window.mainApi?.send('setStoreSettings', { persistentTouchBar: value })
      }
    )

    watch(enableGlobalShortcut, (value) => {
      window.mainApi?.send('setStoreSettings', { enableGlobalShortcut: value })
    })

    watch(
      () => general.lyricBackground,
      (value, oldValue) => {
        if (oldValue !== 'customize') {
          general.savedBackground = oldValue
        }
      }
    )

    watch(
      () => general.language,
      (newValue) => {
        window.mainApi?.send('setStoreSettings', { lang: newValue })
      }
    )

    watch(
      () => general.musicQuality,
      (newValue) => {
        window.mainApi?.send('setStoreSettings', { musicQuality: newValue })
      }
    )

    watch(
      () => general.closeAppOption,
      (newValue) => {
        window.mainApi?.send('setStoreSettings', { closeAppOption: newValue })
      }
    )

    watch(
      () => general.useCustomTitlebar,
      (val) => {
        window.mainApi?.send('setStoreSettings', { useCustomTitlebar: val })
      }
    )

    watch(
      () => general.trayColor,
      (val) => {
        window.mainApi?.send('setStoreSettings', { trayColor: val })
      }
    )

    watch(
      () => general.forceFactor,
      (val) => {
        window.mainApi?.send('setStoreSettings', { forceFactor: val })
      }
    )

    watch(
      () => general.uiScale,
      (val) => {
        window.mainApi?.send('setStoreSettings', { uiScale: val })
      }
    )

    watch(
      () => misc.enableAmuseServer,
      (val) => {
        window.mainApi?.send('setStoreSettings', { enableAmuseServer: val })
      }
    )

    watch(
      () => misc.showHttpLog,
      (val) => {
        window.mainApi?.send('setStoreSettings', { showHttpLog: val })
      }
    )

    const lastfmConnect = () => {
      if (misc.lastfm.enable) return
      window.mainApi?.invoke('lastfm-auth').then((result: { name: string }) => {
        misc.lastfm.enable = result.name !== ''
        misc.lastfm.name = result.name
      })
    }

    const lastfmDisconnect = () => {
      if (!misc.lastfm.enable) return
      misc.lastfm.enable = false
      misc.lastfm.name = ''
      window.mainApi?.send('disconnect-lastfm')
    }

    const updateShortcut = ({ id, type, shortcut }) => {
      const newShortcut = shortcuts.value.find((s) => s.id === id)!
      newShortcut[type] = shortcut
      shortcuts.value = shortcuts.value.map((s) => (s.id === id ? newShortcut : s))
      window.mainApi?.send('setStoreSettings', { shortcuts: cloneDeep(toRaw(shortcuts.value)) })
    }

    const deleteCacheTracks = async (clearAll: boolean = false): Promise<boolean> => {
      return await window.mainApi?.invoke('clearCacheTracks', clearAll)
    }

    const restoreDefaultShortcuts = () => {
      shortcuts.value = cloneDeep(DefaultShortcuts)
      window.mainApi?.send('setStoreSettings', { shortcuts: cloneDeep(toRaw(shortcuts.value)) })
    }

    window.mainApi?.on('resume', () => {
      setTimeout(() => {
        const trayMenu = !(tray.showControl || tray.showLyric) && tray.showIcon
        window.mainApi?.send('setStoreSettings', {
          enableTrayMenu: trayMenu
        })
      }, 5000)
    })

    onMounted(() => {
      // 界面缩放以渲染层持久化值为准：启动时同步一次，避免主进程残留旧值
      // （例如渲染层 localStorage 被清理后，主进程配置里还是 80%）
      window.mainApi?.send('setStoreSettings', { uiScale: general.uiScale })
      // Touch Bar 模式以渲染层持久化值为准，启动时同步一次
      window.mainApi?.send('setStoreSettings', {
        touchBarMode: tray.touchBarMode,
        persistentTouchBar: tray.touchBarMode === 'persistent'
      })

      window.mainApi?.invoke('get-lastfm-session').then((result: { name: string }) => {
        misc.lastfm.name = result.name
        misc.lastfm.enable = result.name !== ''
      })
      if (!autoCacheTrack.path) {
        window.mainApi?.invoke('get-cache-path').then((result: string) => {
          autoCacheTrack.path = result
        })
      }
      deleteCacheTracks(false)
    })

    return {
      theme,
      general,
      localMusic,
      tray,
      enableGlobalShortcut,
      shortcuts,
      misc,
      autoCacheTrack,
      unblockNeteaseMusic,
      updateShortcut,
      deleteCacheTracks,
      restoreDefaultShortcuts,
      lastfmConnect,
      lastfmDisconnect
    }
  },
  {
    persist: {
      omit: ['playerThemeNew']
    }
  }
)
