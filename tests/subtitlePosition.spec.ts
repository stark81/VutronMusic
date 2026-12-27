import assert from 'node:assert/strict'
import { test } from '@playwright/test'
import { subtitlePosition } from '../src/renderer/utils/subtitlePosition'

const cues = [
  { start: 1, end: 2.25 },
  { start: 2.25, end: 3 },
  { start: 4.125, end: 6.5 }
]

test('desktop captions are present only inside [start, end)', () => {
  for (const [time, index, visibleIndex, nextTime] of [
    [0, -1, -1, 1],
    [1, 0, 0, 2.25],
    [2.249, 0, 0, 2.25],
    [2.25, 1, 1, 3],
    [3, 1, -1, 4.125],
    [4.125, 2, 2, 6.5],
    [6.5, 2, -1, undefined]
  ] as const) {
    assert.deepEqual(subtitlePosition(cues, time), { index, visibleIndex, nextTime })
  }
})

test('seeking in either direction resolves the next boundary from the media clock', () => {
  const sequence = [10, 1.5, 3.5, 2.5, 2.5, 4.125, -0.5, 0]
  const positions = sequence.map((time) => subtitlePosition(cues, time))
  assert.deepEqual(
    positions.map((p) => p.visibleIndex),
    [-1, 0, -1, 1, 1, 2, -1, -1]
  )
  assert.deepEqual(
    positions.map((p) => p.nextTime),
    [undefined, 2.25, 4.125, 3, 3, 6.5, 1, 1]
  )
})

test('zero-start and empty tracks', () => {
  assert.equal(subtitlePosition([{ start: 0, end: 2 }], 0).visibleIndex, 0)
  assert.deepEqual(subtitlePosition([], 0), { index: -1, visibleIndex: -1, nextTime: undefined })
})
