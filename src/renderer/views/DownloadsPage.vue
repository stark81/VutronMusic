<template>
  <section class="downloads-page">
    <header>
      <h1>{{ t('downloads.title') }}</h1>
      <div v-if="tasks.length" class="actions">
        <button
          v-if="tasks.some((task) => task.status === 'failed' && task.canRetry)"
          data-action="retry-all"
          @click="execute('retry-all')"
          >{{ t('downloads.retryAll') }}</button
        >
        <button v-if="activeCount" data-action="cancel-all" @click="execute('cancel-all')">
          {{ t('downloads.cancelAll') }}
        </button>
        <button
          v-if="tasks.length > activeCount"
          data-action="clear"
          :title="t('downloads.clearHint')"
          @click="execute('clear')"
          >{{ t('downloads.clear') }}</button
        >
      </div>
    </header>

    <div class="destination">
      <SvgIcon icon-class="folder" />
      <div class="folder">
        <strong>{{ t('downloads.directory') }}</strong>
        <div class="detail truncate" :title="directory">
          {{ directory || t('downloads.pickOnFirst') }}
        </div>
      </div>
      <button v-if="directory" data-action="open" @click="execute('open')">
        {{ t('downloads.open') }}
      </button>
      <button class="primary" data-action="choose" @click="execute('choose')">
        {{ directory ? t('downloads.change') : t('downloads.choose') }}
      </button>
    </div>

    <div v-if="!tasks.length" class="empty">
      <SvgIcon icon-class="download" />
      <strong>{{ t('downloads.noTasks') }}</strong>
      <p>{{ t('downloads.howTo') }}</p>
      <p>{{ t('downloads.sidecars') }}</p>
    </div>
    <template v-else>
      <div class="filters">
        <button
          v-for="key in filters"
          :key="key"
          :aria-pressed="filter === key"
          @click="filter = key"
          >{{ t(`downloads.${key}`) }} <span>{{ counts[key] }}</span></button
        >
      </div>
      <p v-if="!filtered.length" class="empty">{{ t('downloads.noMatches') }}</p>
      <ul v-else>
        <li
          v-for="task in filtered.slice(0, limit)"
          :key="task.id"
          class="download-task"
          :data-task-id="task.id"
          :data-status="task.status"
        >
          <div class="track">
            <strong class="truncate" :title="task.title">{{ task.title }}</strong>
            <div class="detail truncate" :title="task.file || task.directory">
              {{ [task.artist, task.playlist].filter(Boolean).join(' · ') || task.directory }}
            </div>
          </div>
          <div class="transfer">
            <template v-if="task.status === 'downloading'">
              <div class="progress-label">
                <span
                  >{{ bytes(task.received)
                  }}<template v-if="task.total"> / {{ bytes(task.total) }}</template></span
                >
                <span v-if="task.total"
                  >{{ Math.min(100, Math.floor((task.received / task.total) * 100)) }}%</span
                >
              </div>
              <progress
                :aria-label="task.title"
                :value="task.total ? task.received : undefined"
                :max="task.total || 1"
              ></progress>
            </template>
            <template v-else-if="task.status === 'completed'">
              <span v-if="task.received">{{ bytes(task.received) }}</span>
              <span v-for="kind in sidecars" :key="kind" :class="{ missing: !task[kind] }">
                {{ t(`downloads.${kind}`) }} {{ task[kind] ? '✓' : '–' }}
              </span>
            </template>
          </div>
          <span class="status">{{
            task.status === 'downloading' && task.total > 0 && task.received >= task.total
              ? t('downloads.saving')
              : t(`downloads.${task.status}`)
          }}</span>
          <div class="row-action">
            <button
              v-if="task.status === 'queued' || task.status === 'downloading'"
              data-action="cancel"
              @click="execute('cancel', task.id)"
              >{{ t('downloads.cancel') }}</button
            >
            <button
              v-else-if="task.status === 'completed'"
              data-action="reveal"
              :title="task.file"
              @click="execute('reveal', task.id)"
              >{{ t('downloads.reveal') }}</button
            >
            <button
              v-else-if="task.canRetry"
              data-action="retry"
              @click="execute('retry', task.id)"
            >
              {{ t('downloads.retry') }}
            </button>
          </div>
          <div v-if="task.error || task.warnings?.length" class="notice">
            {{ task.error || task.warnings?.join(' · ') }}
          </div>
        </li>
      </ul>
      <button v-if="filtered.length > limit" class="more" @click="limit += pageSize">
        {{ t('downloads.more') }}
      </button>
    </template>
  </section>
</template>

<script setup lang="ts">
import SvgIcon from '../components/SvgIcon.vue'
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { useDownloadsStore } from '../store/downloads'

const { t } = useI18n()
const downloads = useDownloadsStore()
const { directory, tasks, activeCount } = storeToRefs(downloads)
const { execute } = downloads

const sidecars = ['lyrics', 'cover'] as const
const filters = ['all', 'active', 'completed', 'failed', 'cancelled'] as const
const filter = ref<(typeof filters)[number]>('all')
const counts = computed(() => {
  const values = {
    all: tasks.value.length,
    active: activeCount.value,
    completed: 0,
    failed: 0,
    cancelled: 0
  }
  for (const { status } of tasks.value) {
    if (status !== 'downloading' && status !== 'queued') values[status]++
  }
  return values
})
const filtered = computed(() => {
  if (filter.value === 'all') return tasks.value
  return tasks.value.filter(({ status }) =>
    filter.value === 'active'
      ? status === 'downloading' || status === 'queued'
      : status === filter.value
  )
})

// Keep large playlist additions from mounting thousands of progress bars at once.
const pageSize = 80
const limit = ref(pageSize)
watch(filter, () => {
  limit.value = pageSize
})
watch(
  () => tasks.value.length,
  (length) => {
    if (!length) filter.value = 'all'
  }
)

function bytes(size: number) {
  if (size < 1024) return size + ' B'
  if (size < 1024 * 1024) return (size / 1024).toFixed(0) + ' KB'
  return (size / (1024 * 1024)).toFixed(1) + ' MB'
}
</script>

<style scoped lang="scss">
.downloads-page {
  --muted: color-mix(in srgb, var(--color-text) 64%, var(--color-body-bg));
  --tint: color-mix(in srgb, var(--color-primary) 12%, var(--color-body-bg));
  padding: 24px 0 98px;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

[data-theme='dark'] .downloads-page {
  color-scheme: dark;
}

header,
.actions,
.destination,
.filters,
.transfer,
.progress-label {
  display: flex;
  align-items: center;
  gap: 8px;
}

header {
  flex-wrap: wrap;
  justify-content: space-between;
  margin-bottom: 20px;
  h1 {
    margin: 0;
    font-size: 32px;
  }
}

button {
  font-size: 14px;
  font-weight: 600;
  border-radius: 8px;
  padding: 8px 12px;
  white-space: nowrap;
  color: var(--color-text);
  background: var(--color-secondary-bg);
  &:hover,
  &[aria-pressed='true'] {
    background: var(--tint);
    color: var(--color-primary);
  }
  &:focus-visible {
    outline: 2px solid var(--color-primary);
  }
  &.primary {
    color: white;
    background: var(--color-primary);
    &:hover {
      opacity: 0.88;
    }
  }
}

.destination {
  padding: 16px 18px;
  background: var(--color-secondary-bg);
  border-radius: 12px;
  .svg-icon {
    width: 26px;
    height: 26px;
    color: var(--color-primary);
    flex-shrink: 0;
    margin-right: 6px;
  }
  .folder {
    min-width: 0;
    flex: 1;
  }
  [data-action='open'] {
    background: var(--color-body-bg);
  }
}

strong {
  display: block;
  font-size: 16px;
}

.detail {
  margin-top: 4px;
  color: var(--muted);
}

.truncate {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.empty {
  color: var(--muted);
  text-align: center;
  padding: clamp(24px, 9vh, 100px) 0;
  .svg-icon {
    width: 36px;
    height: 36px;
    padding: 16px;
    border-radius: 20px;
    color: var(--color-primary);
    background: var(--tint);
  }
  strong {
    margin: 18px 0 10px;
    color: var(--color-text);
    font-size: 20px;
  }
  p {
    margin: 6px 0;
  }
}

.filters {
  flex-wrap: wrap;
  margin: 22px 0 8px;
  button:not(:hover):not([aria-pressed='true']) {
    color: var(--muted);
    background: none;
  }
  span {
    margin-left: 3px;
    font-weight: 500;
  }
}

ul {
  padding: 0;
  margin: 0;
}

.download-task {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(204px, 26%) 116px 132px;
  align-items: center;
  gap: 6px 12px;
  padding: 14px 4px;
  border-bottom: 1px solid color-mix(in srgb, var(--color-text) 10%, transparent);
  .status,
  .row-action {
    text-align: right;
  }
  .status {
    color: var(--muted);
  }
  &[data-status='downloading'] .status {
    color: var(--color-primary);
  }
  &[data-status='completed'] .status {
    color: light-dark(#127346, #65d39a);
  }
  &[data-status='failed'] .status,
  .notice {
    color: light-dark(#b14125, #ff947d);
  }
  .notice {
    font-size: 13px;
    grid-column: 1 / -1;
    overflow-wrap: anywhere;
  }
}

.transfer {
  flex-wrap: wrap;
  color: var(--muted);
  font-size: 13px;
  .missing {
    opacity: 0.8;
  }
  .progress-label {
    width: 100%;
    justify-content: space-between;
  }
  progress {
    height: 5px;
    width: 100%;
    accent-color: var(--color-primary);
  }
}

.more {
  display: block;
  margin: 18px auto;
}

@media (max-width: 960px) {
  .download-task {
    grid-template-columns: minmax(0, 1fr) 110px 124px;
    .transfer {
      grid-row: 2;
      grid-column: 1;
      &:empty {
        display: none;
      }
    }
    .status {
      grid-column: 2;
    }
    .row-action {
      grid-column: 3;
    }
  }
}
</style>
