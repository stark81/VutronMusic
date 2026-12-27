import assert from 'node:assert/strict'
import { test } from '@playwright/test'
import { parseSubtitle } from '../src/main/utils/subtitleParser'

function line(start: number, end: number, text: string) {
  return { start, end, lyric: { text }, timedSubtitle: true }
}

test('WebVTT in .txt keeps cue boundaries, line breaks and silence', () => {
  const source = [
    '\ufeffWEBVTT test',
    '',
    'NOTE skip this block',
    '00:00.000 --> 00:01.000',
    'not dialogue',
    '',
    'STYLE',
    '::cue { color: red; }',
    '',
    'id-1',
    '00:00:00.000 --> 00:00:01.075 align:start position:50%',
    '<v speaker><i>Hello &amp; hi!</i></v>',
    '<00:00:00.500><c.red>第二行</c>',
    ' ',
    '01:01.2 --> 01:02.44',
    '&lt;3&nbsp;&#x3042;&#33;'
  ].join('\r\n')
  const expected = [line(0, 1.075, 'Hello & hi!\n第二行'), line(61.2, 62.44, '<3 あ!')]
  for (const ext of ['.txt', '.vtt']) assert.deepEqual(parseSubtitle(source, ext), expected)
})

test('SRT supports hours, styling, embedded commas and cue indexes', () => {
  const source = [
    '1',
    '01:20:05,680 --> 01:20:07,910',
    '{\\an8}<font color="red">Hi, hello</font><br />おはよう',
    '',
    '2',
    '01:20:10,000 --> 01:20:11,050',
    'A < B & C > D'
  ].join('\r')
  const expected = [
    line(4805.68, 4807.91, 'Hi, hello\nおはよう'),
    line(4810, 4811.05, 'A < B & C > D')
  ]
  for (const ext of ['.txt', '.srt']) assert.deepEqual(parseSubtitle(source, ext), expected)
})

test('SSA and ASS use event field order, ignore comments, styles and drawing instructions', () => {
  const script = String.raw`[Script Info]
Title: Test
[V4 Styles]
Format: Name, Fontname
[Events]
Format: Marked, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Comment: Marked=0,0:00:00.00,0:00:01.00,Default,,0,0,0,,Comment
Dialogue: Marked=0,0:00:02.75,0:00:03.99,Default,,0,0,0,,{\i1}First, line{\i0}\NLine\htwo
Dialogue: Layer=0,0:00:04.00,0:00:06.00,Default,,0,0,0,,{\p1}m 20 20 l 90 90{\p0}文字
Format: End, Start, Text
Dialogue: 0:00:08.30,0:00:07.00,Last
[Fonts]
Dialogue: 0:00:09.00,0:00:08.40,no
`
  const expected = [
    line(2.75, 3.99, 'First, line\nLine two'),
    line(4, 6, '文字'),
    line(7, 8.3, 'Last')
  ]
  for (const ext of ['.ssa', '.ass', '.txt']) assert.deepEqual(parseSubtitle(script, ext), expected)
})

test('splits overlaps into disjoint intervals, including nested and simultaneous dialogue', () => {
  const input = [
    '00:03.000 --> 00:04.000\nshort',
    '00:01.000 --> 00:05.000\nlong',
    '00:03.000 --> 00:04.000\nsecond',
    '00:05.000 --> 00:06.000\nnext'
  ].join('\n\n')
  assert.deepEqual(parseSubtitle(input, '.vtt'), [
    line(1, 3, 'long'),
    line(3, 4, 'long\nshort\nsecond'),
    line(4, 5, 'long'),
    line(5, 6, 'next')
  ])
})

test('rejects invalid or empty cues, keeping subsequent valid cues', () => {
  const input = [
    '00:60.123 --> 01:05.000\ninvalid',
    '00:02.000 --> 00:02.000\nempty interval',
    '00:04.000 --> 00:03.000\nreversed',
    '00:05.000 --> 00:06.000\n<i></i>',
    '00:07.003 --> 00:08.900\nok'
  ].join('\n\n')
  assert.deepEqual(parseSubtitle(input, '.vtt'), [line(7.003, 8.9, 'ok')])
})

test('LRC is delegated, unrelated TXT and empty subtitles do not suppress fallback', () => {
  assert.equal(parseSubtitle('[0:1.5]Early', '.lrc'), null)
  assert.equal(parseSubtitle('[00:12.00][01:30.00]chorus', '.lrc'), null)
  assert.equal(parseSubtitle('[1000,200](1,1,1)Test', '.lrc'), null)
  assert.equal(parseSubtitle('[ar:demo]\n[00:05.15]Timed', '.txt'), null)
  assert.equal(parseSubtitle('[00:00.20]<00:00.20>词<00:00.50>', '.lrc'), null)
  assert.deepEqual(parseSubtitle('[ar:demo]\n[ti:title]', '.lrc'), [])
  assert.deepEqual(parseSubtitle('[title]\nChapter at 00:01', '.txt'), [])
  assert.deepEqual(parseSubtitle('Readme [00:00.00] example', '.txt'), [])
  assert.deepEqual(parseSubtitle('WEBVTT\n\nNOTE no cues', '.vtt'), [])
  assert.deepEqual(parseSubtitle('', '.lrc'), [])
})
