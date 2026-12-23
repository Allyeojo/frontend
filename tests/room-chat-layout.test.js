import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ADOPTION_CHAT_RAIL_MIN_WIDTH,
  shouldOpenRoomChat,
} from '../src/pages/trip/roomChatLayout.js'

test('the travel destination adoption stage opens its adjacent chat rail by default', () => {
  for (const width of [ADOPTION_CHAT_RAIL_MIN_WIDTH, 1024, 1280, 1440]) {
    assert.equal(shouldOpenRoomChat(1, true, width), true)
  }
})

test('narrow screens and rooms without chat support do not auto-open an overlay', () => {
  assert.equal(shouldOpenRoomChat(1, true, ADOPTION_CHAT_RAIL_MIN_WIDTH - 1), false)
  assert.equal(shouldOpenRoomChat(1, false, 1440), false)
  assert.equal(shouldOpenRoomChat(1, undefined, 1440), false)
})

test('the other stages keep their existing chat defaults', () => {
  assert.equal(shouldOpenRoomChat(0, true, 1440), false)
  assert.equal(shouldOpenRoomChat(2, true, 1050), true)
  assert.equal(shouldOpenRoomChat(2, true, 1049), false)
  assert.equal(shouldOpenRoomChat(3, true, 1440), false)
})
