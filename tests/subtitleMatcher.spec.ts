import assert from 'node:assert/strict'
import { mkdir, symlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from '@playwright/test'
import { findSubtitleCandidates } from '../src/main/utils/subtitleMatcher'

async function fixture(names: string[]) {
  const root = test.info().outputPath('media')

  const file = (name: string) => path.join(root, name)
  const put = async (name: string) => {
    await mkdir(path.dirname(file(name)), { recursive: true })
    await writeFile(file(name), '')
  }
  for (const name of names) await put(name)
  const relative = (name: string) =>
    path.relative(root, name).split(path.sep).join('/').normalize('NFC')
  const find = async (name: string, allow: (target: string) => boolean = () => true) => {
    const results = await findSubtitleCandidates(file(name), (p) => {
      return (p === root || p.startsWith(root + path.sep)) && allow(relative(p))
    })
    return results.map(relative)
  }
  return { find, file, put }
}

test('orders exact sidecars by location and format, respecting Unicode and audio extension', async () => {
  const { find } = await fixture([
    '01_か\u3099.MP3',
    '０１_が.LrC',
    '01_が.mp3.vtt',
    '01_が.WaV.vtt',
    '01_が.VTT',
    '01_が.srt',
    '01_が.ass',
    '01_が.ssa',
    '01_が.txt',
    '01_が.vtt.bak',
    '01_が(SE).vtt',
    '字幕/01_が.lrc'
  ])
  assert.deepEqual(await find('01_か\u3099.MP3'), [
    '０１_が.LrC',
    '01_が.mp3.vtt',
    '01_が.VTT',
    '01_が.srt',
    '01_が.ass',
    '01_が.ssa',
    '01_が.txt',
    '字幕/01_が.lrc'
  ])
})

test('prefers exact stems over language variants and respects separate language tracks', async () => {
  const { find, put } = await fixture([
    '01.mp3',
    '01.srt',
    '01.zh-Hans-CN.lrc',
    '01.mp3.ja.vtt',
    '01.en_US.srt',
    '01.commentary.vtt'
  ])
  assert.deepEqual(await find('01.mp3'), [
    '01.srt',
    '01.zh-Hans-CN.lrc',
    '01.mp3.ja.vtt',
    '01.en_US.srt'
  ])
  await put('01.en_US.flac')
  assert.deepEqual(await find('01.mp3'), ['01.srt', '01.zh-Hans-CN.lrc', '01.mp3.ja.vtt'])
  assert.deepEqual(await find('01.en_US.flac'), ['01.en_US.srt'])
})

test('finds scripts across one release but skips nested and sibling works', async () => {
  const { find } = await fixture([
    'RJ000001/audio/Disc 1/01.wav',
    'RJ000001/script/CD01/01.txt',
    'RJ000001/script/Disc 2/01.lrc',
    'RJ000001/07 字幕/翻译/01.lrc',
    'RJ000001/RJ000002/01.vtt',
    'RJ000003/字幕/01.lrc',
    'script/01.vtt'
  ])
  assert.deepEqual(await find('RJ000001/audio/Disc 1/01.wav'), [
    'RJ000001/script/CD01/01.txt',
    'RJ000001/07 字幕/翻译/01.lrc'
  ])
})

test('distinguishes mirrored versions and declines an ambiguous shared script', async () => {
  const { find } = await fixture([
    'RJ000001/audio/With SE/01.mp3',
    'RJ000001/audio/No SE/01.mp3',
    'RJ000001/audio/No SE/01.lrc',
    'RJ000001/script/With SE/01.txt',
    'RJ000001/字幕/No SE/01.vtt',
    'RJ000001/民间汉化/01.lrc'
  ])
  assert.deepEqual(await find('RJ000001/audio/With SE/01.mp3'), ['RJ000001/script/With SE/01.txt'])
  assert.deepEqual(await find('RJ000001/audio/No SE/01.mp3'), [
    'RJ000001/audio/No SE/01.lrc',
    'RJ000001/字幕/No SE/01.vtt'
  ])
})

test('disambiguates by explicit extension and does not search unrelated albums', async () => {
  const { find } = await fixture([
    'Album/MP3/01.mp3',
    'Album/WAV/01.wav',
    'Album/民间汉化/01.wav.vtt',
    'Album/script/01.lrc',
    'Album/Unrelated/01.mp3.srt',
    'Other/字幕/01.mp3.ssa'
  ])
  assert.deepEqual(await find('Album/MP3/01.mp3'), [])
  assert.deepEqual(await find('Album/WAV/01.wav'), ['Album/民间汉化/01.wav.vtt'])
})

test('skips symlinks, denied directories and files, and invalid targets', async () => {
  const { find, file } = await fixture([
    'Album/01.mp3',
    'Album/01.vtt',
    'Album/script/01.txt',
    'Album/字幕/01.srt',
    'Outside/01.lrc'
  ])
  if (process.platform !== 'win32') await symlink(file('Outside/01.lrc'), file('Album/01.lrc'))
  await symlink(
    file('Outside'),
    file('Album/Lyrics'),
    process.platform === 'win32' ? 'junction' : 'dir'
  )
  const allow = (p: string) => {
    assert.ok(!p.startsWith('Album/script/'))
    return p !== 'Album/script' && p !== 'Album/01.vtt'
  }
  assert.deepEqual(await find('Album/01.mp3', allow), ['Album/字幕/01.srt'])
  assert.deepEqual(await find('Album/01.mp3', () => false), [])
  assert.deepEqual(await find('Album/01.wav'), [])
  assert.deepEqual(await find('Album/01.vtt'), [])
  assert.deepEqual(await findSubtitleCandidates('01.mp3', () => true), [])
})
