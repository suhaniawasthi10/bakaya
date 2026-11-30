import test from 'node:test'
import assert from 'node:assert/strict'
import {parseCommand, createVoice} from '../public/voice.js'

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


test('guided audio waits for speaker and microphone end and ignores late events after cancellation', async t => {
  let mic, speaker
  let starts = 0
  class Mic {
    start() { mic = this; starts++ }
    stop() {}
    abort() { this.onend() }
  }
  const previous = globalThis.window
  globalThis.window = {SpeechRecognition: Mic, SpeechSynthesisUtterance: class {constructor(text) { this.text = text }},
    speechSynthesis: {speak(u) { speaker = u }, cancel() {}}}
  t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous })
  const audio = createVoice(() => {}, () => {})
  const controller = new AbortController()
  const turn = async () => {
    await audio.speakAndWait('For this bill?', 'en-IN', controller.signal)
    return audio.listenOnce('en-IN', controller.signal)
  }
  const reply = turn()
  assert.equal(starts, 0)
  speaker.onend()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(starts, 1)
  const send = (m, transcript) => m.onresult({resultIndex: 0, results: [Object.assign([{transcript}], {isFinal:true})]})
  send(mic, 'yes')
  send(mic, 'no')
  mic.onend()
  assert.equal(await reply, 'yes')
  const old = mic
  const cancelled = audio.listenOnce('en-IN', controller.signal)
  send(old, 'old answer')
  controller.abort()
  send(mic, 'late answer')
  await assert.rejects(cancelled, {name:'AbortError'})
  const errorTurn = audio.listenOnce('en-IN', new AbortController().signal)
  mic.onerror({error:'not-allowed'})
  mic.onend()
  await assert.rejects(errorTurn, /denied/)
})

test('Hindi speech waits for a Hindi voice and pronounces ledger numbers in words', async t => {
  const prior = globalThis.window
  t.after(() => { if (prior === undefined) delete globalThis.window; else globalThis.window = prior })
  const hindi = {name: 'Lekha', lang: 'hi_IN', localService: true}
  let voices = [{lang: 'en-US'}]
  let spoken
  const synth = {getVoices: () => voices, cancel() {}, speak(u) { spoken = u; u.onend() }}
  globalThis.window = {speechSynthesis: synth, SpeechSynthesisUtterance: class {constructor(text) { this.text = text }}}
  const audio = createVoice(() => {}, () => {})
  const turn = audio.speakAndWait('Sharma Garments को ₹20,000 मिले। ₹65,000.50 बाकी। 10 अगस्त 2026।', 'hi-IN', new AbortController().signal)
  assert.equal(spoken, undefined)
  voices = [hindi]
  await turn
  assert.equal(spoken.voice, hindi)
  assert.equal(spoken.text, 'Sharma Garments को बीस हज़ार रुपये मिले। पैंसठ हज़ार रुपये और पचास पैसे बाकी। दस अगस्त दो हज़ार छब्बीस।')
})
