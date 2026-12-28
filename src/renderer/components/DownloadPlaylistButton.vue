<template>
  <ButtonTwoTone
    v-if="isElectron"
    class="download-playlist"
    icon-class="download"
    color="grey"
    :disabled="preparing"
    @click="downloadPlaylist"
  >
    {{ $t(preparing ? 'downloads.preparing' : 'downloads.playlist') }}
  </ButtonTwoTone>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ButtonTwoTone from './ButtonTwoTone.vue'
import { useDownloadsStore } from '../store/downloads'
import { usePluginMusic } from '../store/pluginMusic'
import { useNormalStateStore } from '../store/state'
import { collectPlaylistTracks, type DownloadGroup } from '../utils/downloadPlaylist'

const props = defineProps<{ name: string; groups: DownloadGroup[] }>()
const isElectron = window.env?.isElectron || false
const preparing = ref(false)
const { t } = useI18n()
const { showToast } = useNormalStateStore()
const { fetchPlaylistTracks } = usePluginMusic()
const downloads = useDownloadsStore()

const downloadPlaylist = async () => {
  if (preparing.value) return
  const { name, groups } = props
  preparing.value = true
  try {
    const { tracks, total } = await collectPlaylistTracks(groups, fetchPlaylistTracks)
    if (!tracks.length) return showToast(t(total ? 'downloads.loadFailed' : 'downloads.empty'))
    await downloads.enqueue(tracks, name)
    if (tracks.length < total) {
      showToast(t('downloads.partial', { count: tracks.length, total }))
    }
  } finally {
    preparing.value = false
  }
}
</script>
