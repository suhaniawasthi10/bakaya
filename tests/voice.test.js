import test from 'node:test'
import assert from 'node:assert/strict'
import {parseCommand} from '../public/voice.js'

test('spoken edits reuse the same parser as typed input', () => {
  assert.deepEqual(parseCommand('date 13 October.'), {action: 'delivery', value: '2026-10-13'})
  assert.deepEqual(parseCommand('रकम ९० हज़ार।'), {action: 'amount', value: 90000})
  assert.equal(parseCommand('date 31 February'), null)
  assert.equal(parseCommand('this is not sahi'), null)
  for (const [word, action] of [['sahi','accept'], ['गलत','edit'], ['agla','next'], ['no written terms','noTerms']]) {
    assert.deepEqual(parseCommand(word), {action})
  }
})
test('short receipt answers act only in the payment context', () => {
  const p = {assignment: 'pending', date: '', amount: 20000}
  assert.equal(parseCommand('yes'), null)
  assert.deepEqual(parseCommand('हाँ', p), {action: 'assignPayment', value: 'confirmed'})
  assert.deepEqual(parseCommand('pata nahi', p), {action: 'assignPayment', value: 'unsure'})
  p.assignment = 'confirmed'
  for (const phrase of ['10 August','date 10 August','payment date 10 August','भुगतान की तारीख १० अगस्त']) {
    assert.deepEqual(parseCommand(phrase, p), {action: 'paidDate', value: '2026-08-10'})
  }
  assert.deepEqual(parseCommand('delivery date 14 July', p), {action: 'delivery', value: '2026-07-14'})
  assert.deepEqual(parseCommand('received bees hazaar', p), {action: 'paidAmount', value: 20000})
})
