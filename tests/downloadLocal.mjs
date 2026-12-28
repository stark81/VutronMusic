// node tests/downloadLocal.mjs <packaged executable> <sample MP3> <adjacent VTT> [screenshots directory]
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  realpathSync,
  rmSync
} from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { _electron as electron } from 'playwright'

const [exe, song, subtitles, evidence] = process.argv.slice(2)
assert(exe && song && subtitles)
const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'vutron-export-')))
const [media, first, second] = ['source', 'output', '保存目录 B'].map((name) =>
  path.join(root, name)
)
for (const dir of [media, first, second]) mkdirSync(dir)
if (evidence) mkdirSync(evidence, { recursive: true })
const mp3 = readFileSync(song)
const vtt = readFileSync(subtitles)
const jpg = readFileSync(new URL('../src/renderer/assets/images/default.jpg', import.meta.url))
const original = {
  'Home Sweet Home.mp3': mp3,
  'Home Sweet Home.mp3.vtt': vtt,
  'Home Sweet Home.jpg': jpg
}
for (const [file, data] of Object.entries(original)) writeFileSync(path.join(media, file), data)
const app = await electron.launch({
  executablePath: exe,
  args: ['--user-data-dir=' + path.join(root, 'profile')],
  timeout: 45000,
  env: { ...process.env, NODE_ENV: 'production' }
})
const win = await app.firstWindow()
const choose = (dir) =>
  app.evaluate(({ dialog }, selected) => {
    dialog.showOpenDialog = async () => ({
      canceled: !selected,
      filePaths: selected ? [selected] : []
    })
  }, dir)
const state = () =>
  win.evaluate(
    async () => (await window.mainApi.invoke('music-download', { action: 'list' })).state
  )
const errors = []
win.on('pageerror', (e) => errors.push(e.message))
async function verify(count, dir) {
  await win.waitForFunction((n) => {
    const state = document
      .querySelector('#app')
      .__vue_app__.config.globalProperties.$pinia._s.get('downloads')
    return (
      state.tasks.length === n &&
      !state.tasks.some((t) => ['queued', 'downloading'].includes(t.status))
    )
  }, count)
  const { tasks, directory } = await state()
  const [task] = tasks
  assert.equal(task.status, 'completed', task.error)
  assert.equal(directory, dir)
  assert.equal(path.dirname(task.file), dir)
  assert(task.lyrics && task.cover)
  assert(readFileSync(task.file).equals(mp3))
  const stem = task.file.slice(0, -4)
  assert(readFileSync(stem + '.jpg').equals(jpg))
  const text = readFileSync(stem + '.vtt', 'utf8')
  assert(text.startsWith('WEBVTT'))
  assert.equal(text.match(/-->/g).length, vtt.toString().match(/-->/g).length)
  assert.equal(new Set(tasks.map((t) => t.file)).size, count)
}
try {
  win.setDefaultTimeout(15000)
  await win.waitForFunction(() =>
    document
      .querySelector('#app')
      ?.__vue_app__?.config.globalProperties.$pinia._s.get('pluginMusic')
      ?.services.some((s) => s.type === 'local')
  )
  await win.evaluate(() => {
    const p = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
    p.get('pluginMusic').enableLibrary = false
    p.get('pluginMusic').enableStream = false
    p.get('player').volume = 0
    p.get('audioEngine').setDevice({ type: 'none' })
    location.hash = '/localMusic'
  })
  await choose(media)
  await win.locator('.dir-actions button').first().click()
  await win.locator('.confirm-single .button:not(.disable)').click()
  const row = win.locator('.local-music .track-item').first()
  await row.waitFor()
  await choose(first)
  await row.locator('.track').click({ button: 'right' })
  await win.locator('.download-track:visible').first().click()
  await verify(1, first)
  console.log('PASS real MP3 via context menu, matching VTT cue count and exact JPEG bytes')
  await win.locator('.download-nav').first().click()
  const change = win.locator('[data-action="choose"]')
  await choose('')
  await change.click()
  assert.equal((await state()).directory, first)
  await choose(second)
  await change.click()
  await win.waitForFunction(
    (dir) => document.querySelector('.destination .detail')?.title === dir,
    second
  )
  await win.evaluate(() => {
    location.hash = '/localMusic'
  })
  await row.locator('.trackitem .title').first().dblclick()
  await win.locator('.subtitle-source').waitFor()
  await win.locator('.download-current').first().click()
  await verify(2, second)
  console.log('PASS player bar, directory change and cancelled directory chooser')
  await win.locator('.local-music .tab .icon').first().click()
  await win
    .locator('.local-folders:visible')
    .first()
    .locator('..')
    .locator('.item:visible')
    .last()
    .click()
  await row.locator('input[type="checkbox"]').check()
  await win.locator('.download-selected').first().click()
  await verify(3, second)
  assert.equal(readdirSync(first).length, 3)
  assert.equal(readdirSync(second).length, 6)
  for (const [file, data] of Object.entries(original))
    assert(readFileSync(path.join(media, file)).equals(data))
  assert.equal(readdirSync(media).length, 3)
  await win.locator('.download-nav').first().click()
  await win.locator('.download-task[data-status="completed"]').nth(2).waitFor()
  if (evidence) await win.screenshot({ path: path.join(evidence, 'local-export.png') })
  assert.deepEqual(errors, [])
  console.log(
    'PASS selected tracks, non-overwriting repeat, source untouched and no renderer errors'
  )
} catch (e) {
  console.error('errors', errors, 'state', await state().catch(() => null))
  if (evidence)
    await win.screenshot({ path: path.join(evidence, 'export-error.png') }).catch(() => {})
  throw e
} finally {
  await app.close()
  rmSync(root, { recursive: true, force: true })
}
