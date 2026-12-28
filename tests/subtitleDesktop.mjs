// Run with node tests/subtitleDesktop.mjs <packaged executable> [sample directory].
// The isolated test drives real playback. Only the native directory picker is automated.
import { _electron as electron } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const [exe, samples] = process.argv.slice(2)
assert(exe)
const root = mkdtempSync(path.join(os.tmpdir(), 'vutron-subtitles-'))
const media = path.join(root, 'media')
mkdirSync(media)
const wav = Buffer.alloc(44 + 16000 * 12)
wav.write('RIFF')
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(8000, 24)
wav.writeUInt32LE(16000, 28)
wav.writeUInt16LE(2, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(wav.length - 44, 40)
const put = (name, data) => writeFileSync(path.join(media, 'CueTest' + name), data)
put('.wav', wav)
put(
  '.wav.vtt',
  'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n第一行\nSecond line\n\n00:00:05.000 --> 00:00:09.000\nAfter gap'
)
put('.ja.srt', '1\n00:00:05,000 --> 00:00:08,000\nSRT OK')
put('.ass', '[Events]\nDialogue: 0,0:00:05.00,0:00:08.00,Default,,0,0,0,,ASS OK')
put('.ssa', '[Events]\nDialogue: Marked=0,0:00:05.00,0:00:08.00,Default,,0,0,0,,SSA OK')
put('.txt', 'This is a readme, not timed lyrics.')
const app = await electron.launch({
  executablePath: exe,
  args: ['--user-data-dir=' + path.join(root, 'profile')],
  timeout: 45000,
  env: { ...process.env, NODE_ENV: 'production' }
})
const errors = []
try {
  const win = await app.firstWindow()
  const checkPage = (w) =>
    w.on('pageerror', (e) => errors.push(w.url().split('#')[0] + ' ' + e.stack))
  checkPage(win)
  win.setDefaultTimeout(60000)
  assert.equal(await app.evaluate(({ app }) => app.isPackaged), true)
  await win.waitForFunction(() =>
    document
      .querySelector('#app')
      ?.__vue_app__?.config.globalProperties.$pinia._s.get('pluginMusic')
      ?.services.some((s) => s.type === 'local')
  )
  const useDefault = process.env.OSD_DEFAULT_OUTPUT === '1'
  console.log('Audio output', useDefault ? 'default (player gain zero)' : 'silent Web Audio sink')
  await win.evaluate((useDefault) => {
    const p = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
    p.get('pluginMusic').enableLibrary = false
    p.get('pluginMusic').enableStream = false
    p.get('player').volume = 0
    // Silent Web Audio sink still decodes and advances the actual playback clock.
    if (!useDefault) p.get('audioEngine').setDevice({ type: 'none' })
    location.hash = '/localMusic'
  }, useDefault)
  const folders = [media, ...(samples ? [path.resolve(samples)] : [])]
  await app.evaluate(({ dialog }, dirs) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: dirs })
  }, folders)
  await win.locator('.dir-actions button').first().click()
  await win.locator('.confirm-single .button:not(.disable)').click()
  const row = win.locator('.track-item').filter({ hasText: 'CueTest' }).first()
  await row.waitFor()
  console.log('Library loaded', await win.locator('.content-info .text').first().innerText())
  await win.locator('.local-music .tab .icon').first().click()
  await win.locator('.local-folders:visible').first().click()
  await win.locator('.dir-item label').first().waitFor()
  assert.equal(await win.locator('.dir-item label').count(), folders.length)
  await win.locator('.confirm-single .button:not(.disable)').click()
  await row.waitFor()
  console.log('Reopened folder settings and retained all directories')
  const play = async (row) => {
    const prev = await win.evaluate(() => window.vutronmusic.currentTrack.id)
    await row.locator('.trackitem .title').first().dblclick()
    await win.waitForFunction(
      (last) =>
        window.vutronmusic.currentTrack.id !== last &&
        window.vutronmusic.playing &&
        window.vutronmusic.progress > 0.45,
      prev
    )
  }
  await play(row)
  const src = win.locator('.subtitle-source')
  await src.waitFor()
  const choices = src.locator('select')
  const options = await choices.locator('option').allTextContents()
  assert.equal(options.length, 4)
  console.log('Auto match', options)
  const toggle = () => win.locator('.middle button').last().click()
  const open = async () => {
    const ready = app.waitForEvent('window', { timeout: 30000 })
    await toggle()
    const osd = await ready
    checkPage(osd)
    osd.setDefaultTimeout(30000)
    await osd.waitForLoadState('domcontentloaded')
    return osd
  }
  let osd = await open()
  const expectText = async (text) =>
    osd.waitForFunction((t) => document.querySelector('.subtitle span')?.textContent === t, text, {
      timeout: 30000
    })
  const seek = async (t) =>
    win.evaluate((t) => {
      document
        .querySelector('#app')
        .__vue_app__.config.globalProperties.$pinia._s.get('player').seek = t
    }, t)
  const pause = async () => {
    await win.locator('.middle button.play').click()
    await win.waitForFunction(() => !window.vutronmusic.playing, undefined, { polling: 125 })
  }
  const resume = async () => {
    await win.locator('.middle button.play').click()
    await win.waitForFunction(() => window.vutronmusic.playing)
  }
  await seek(0.15)
  await expectText('')
  await expectText('第一行\nSecond line')
  console.log('Start', await win.evaluate(() => window.vutronmusic.progress))
  if (process.env.OSD_EVIDENCE)
    await osd.screenshot({ path: process.env.OSD_EVIDENCE, omitBackground: true })
  await expectText('')
  console.log('Gap', await win.evaluate(() => window.vutronmusic.progress))
  await seek(5.25)
  await expectText('After gap')
  await pause()
  await seek(4)
  await expectText('')
  await seek(6.1)
  await expectText('After gap')
  for (const ext of ['srt', 'ssa', 'ass', 'vtt']) {
    const index = (await choices.locator('option').allTextContents()).findIndex((name) =>
      name.trim().endsWith('.' + ext)
    )
    await choices.selectOption(String(index))
    await expectText(ext === 'vtt' ? 'After gap' : ext.toUpperCase() + ' OK')
    assert.equal(await win.evaluate(() => window.vutronmusic.playing), false)
    if (ext === 'srt') {
      put('.lrc', '[00:00.00]暂无歌词')
      put('.en.vtt', 'WEBVTT\n\n00:00:04.000 --> 00:00:08.000\nNew file')
      await win.evaluate(() =>
        document
          .querySelector('#app')
          .__vue_app__.config.globalProperties.$pinia._s.get('pluginMusic')
          .scanLocalMusic()
      )
      await win.waitForFunction(
        () => document.querySelector('.subtitle-source select')?.options.length === 5
      )
      assert.match(await choices.evaluate((el) => el.selectedOptions[0].textContent), /ja.srt/)
      await expectText('SRT OK')
      console.log('Rescan found new VTT, ignored placeholder LRC and retained SRT')
    }
  }
  console.log('Seek, pause, switch SRT/SSA/ASS/VTT OK')
  await Promise.all([osd.waitForEvent('close'), toggle()])
  osd = await open()
  await expectText('After gap')
  await osd.waitForTimeout(300)
  const desktop = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((b) => [
      b.webContents.getURL().includes('osdlyric'),
      b.isVisible(),
      b.isAlwaysOnTop()
    ])
  )
  assert(desktop.some(([o, v, t]) => o && v && t))
  console.log('OSD reopened on top at paused position')
  for (const mode of ['normal', 'small']) {
    const ready = app.waitForEvent('window', { timeout: 30000 })
    await win.evaluate((mode) => {
      document
        .querySelector('#app')
        .__vue_app__.config.globalProperties.$pinia._s.get('osdLyric').type = mode
    }, mode)
    osd = await ready
    checkPage(osd)
    await expectText('After gap')
    console.log('OSD mode', mode, 'OK')
  }
  await seek(8.3)
  await resume()
  await expectText('')
  console.log('Last cue cleared', await win.evaluate(() => window.vutronmusic.progress))
  await pause()
  if (samples) {
    const rows = win.locator('.local-music .track-item')
    const total = await rows.count()
    console.log('Rows', total)
    assert.equal(total, 8)
    let read = 0
    for (let k = 0; k < total; k++) {
      const item = rows.nth(k)
      if ((await item.textContent()).includes('CueTest')) continue
      await play(item)
      await src.waitFor()
      const name = await src.evaluate((el) => el.firstChild.textContent.trim())
      const count = await choices.locator('option').count()
      const countLines = await win.evaluate(
        () =>
          document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('lyric')
            .lyrics.length
      )
      assert(countLines > 0)
      read += count || 1
      console.log('Local sample', k, name.trim(), count || 1, 'subtitle file(s)')
      await pause()
      for (let i = 0; i < (count || 1); i++) {
        if (i) await choices.selectOption(String(i))
        const line = await win.evaluate(() =>
          document
            .querySelector('#app')
            .__vue_app__.config.globalProperties.$pinia._s.get('lyric')
            .lyrics.find((l) => l.end > l.start && l.lyric.text.trim())
        )
        assert(line)
        await seek((line.start + line.end) / 2)
        if (line.timedSubtitle) await expectText(line.lyric.text)
        else
          await osd.waitForFunction(
            (t) => document.querySelector('.container')?.textContent?.includes(t),
            line.lyric.text,
            { timeout: 30000 }
          )
      }
    }
    assert.equal(read, 8)
  }
  assert.deepEqual(errors, [])
  console.log('PASS')
} catch (e) {
  console.log('Page errors', errors)
  for (const w of app.windows())
    console.log(
      'Window',
      w.url(),
      await w
        .evaluate(() => [
          document.visibilityState,
          window.vutronmusic?.progress,
          window.vutronmusic?.playing,
          document.querySelector('.subtitle-source')?.firstChild.textContent,
          document.querySelector('.subtitle span')?.innerText?.length,
          document.querySelectorAll('.track-item').length
        ])
        .catch(() => null)
    )
  throw e
} finally {
  await app.close()
  rmSync(root, { recursive: true, force: true })
}
