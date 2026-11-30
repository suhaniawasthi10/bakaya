import test from 'node:test'
import assert from 'node:assert/strict'
import {parseStory, questions} from '../public/parser.js'
import {runReview} from '../public/review.js'

const story = 'Sharma Garments ko 14 July ko 85 hazaar ka maal gaya, koi likha nahi. Bees hazaar mil gaye. Gupta Traders ko 3 September ko 35 hazaar ka maal gaya, koi likha nahi.'
function fixture(answers) {
  const rows = parseStory(story)
  const prompts = []
  const selected = []
  const events = []
  const controller = new AbortController()
  const options = {rows, startIndex: 0, language: 'en-IN', signal: controller.signal,
    issuesFor: row => questions(row, '2026-11-30'), select: i => selected.push(i), refresh() {},
    draftFor: buyer => 'Edited draft for ' + buyer, status: phase => events.push(phase),
    audio: {async speakAndWait(prompt) { prompts.push(prompt) }, async listenOnce() {
      assert.ok(answers.length, 'unexpected question')
      return answers.shift()
    }}}
  return {options, prompts, selected, controller, events, rows}
}
test('yes assigns the receipt, date updates only receipt, yes reads current draft and progresses', async () => {
  const f = fixture(['haan', '10 August', 'yes', 'no'])
  await runReview(f.options)
  assert.equal(f.rows[0].payment.date, '2026-08-10')
  assert.equal(f.rows[0].delivery, '2026-07-14')
  assert.match(f.prompts[1], /65,000/)
  assert.ok(f.prompts.includes('Edited draft for Sharma Garments'))
  assert.ok(!f.prompts.includes('Edited draft for Gupta Traders'))
  assert.deepEqual(f.selected, [0, 1])
})
test('Hindi unsure holds Sharma and continues directly to Gupta', async () => {
  const f = fixture(['पता नहीं', 'हाँ'])
  f.options.language = 'hi-IN'
  await runReview(f.options)
  assert.equal(f.rows[0].payment.assignment, 'unsure')
  assert.match(f.prompts[1], /रोक दिया/)
  assert.match(f.prompts[2], /Gupta Traders/)
  assert.deepEqual(f.selected, [0, 1])
})
test('empty and unclear inputs repeat once then pause without mutation', async () => {
  const f = fixture(['', 'maybe after lunch'])
  await assert.rejects(runReview(f.options), /restart/)
  assert.equal(f.prompts.length, 2)
  assert.equal(f.rows[0].payment.assignment, 'pending')
})
test('a late final after Stop cannot change the invoice', async () => {
  const f = fixture([])
  f.options.audio.listenOnce = async () => { f.controller.abort(); return 'yes' }
  await assert.rejects(runReview(f.options), {name: 'AbortError'})
  assert.equal(f.rows[0].payment.assignment, 'pending')
})
test('missing invoice facts open the mic one at a time before receipt allocation', async () => {
  const f = fixture(['maybe 80 thousand', 'eighty-five thousand rupees', 'fourteenth of July', 'nothing in writing', 'unsure', 'no'])
  f.rows[0].amount = null
  f.rows[0].delivery = ''
  f.rows[0].termsKnown = false
  await runReview(f.options)
  const row = f.rows[0]
  assert.deepEqual([row.amount, row.delivery, row.termsKnown, row.writtenDays], [85000, '2026-07-14', true, null])
  assert.equal(row.payment.assignment, 'unsure')
  assert.match(f.prompts[1], /try again/)
  assert.match(f.prompts[4], /20,000/)
  assert.deepEqual(f.selected, [0, 1])
})
test('unknown buyer and unusual amount still require manual confirmation', async () => {
  const f = fixture(['500'])
  f.rows[0].amount = null
  await assert.rejects(runReview(f.options), /Confirm this unusual amount/)
  assert.equal(f.rows[0].payment.assignment, 'pending')
  f.rows[0].buyer = ''
  await assert.rejects(runReview(f.options), /buyer’s name/)
})
test('spoken receipt dates allow words and repeat a negated date before using it', async () => {
  for (const [reply, expected] of [['दस अगस्त', '2026-08-10'], ['the twenty first of August', '2026-08-21']]) {
    const f = fixture(['yes', 'not 10 August', reply, 'no', 'no'])
    await runReview(f.options)
    assert.equal(f.rows[0].payment.date, expected)
    assert.match(f.prompts[2], /try again/)
  }
})
test('Hindi replies confirm the remaining balance and read back the receipt month in Hindi', async () => {
  const f = fixture(['हाँ', 'दस अगस्त', 'नहीं', 'नहीं'])
  f.options.language = 'hi-IN'
  await runReview(f.options)
  assert.match(f.prompts[1], /₹65,000 बकाया है। भुगतान किस तारीख को मिला/)
  assert.match(f.prompts[2], /10 अगस्त 2026/)
})

test('desktop answer field is ready before each question is spoken', async () => {
  const f = fixture([])
  const replies = ['unsure', 'no']
  const turns = []
  f.options.audio.prepareAnswer = () => { turns.push('field'); return Promise.resolve(replies.shift()) }
  f.options.audio.speakAndWait = async text => { if (text.includes('?')) turns.push('question') }
  await runReview(f.options)
  assert.deepEqual(turns, ['field', 'question', 'field', 'question'])
  assert.equal(f.rows[0].payment.assignment, 'unsure')
})

test('Hindi guided review accepts natural amount, date and no-terms replies', async () => {
  const f = fixture(['शायद पचासी हज़ार रुपये', 'पचासी हज़ार रुपये।', 'चौदह जुलाई', 'कोई लिखित शर्त नहीं थी।', 'हाँ', 'दस अगस्त', 'नहीं', 'नहीं'])
  f.options.language = 'hi-IN'
  Object.assign(f.rows[0], {amount: null, delivery: '', termsKnown: false})
  await runReview(f.options)
  const row = f.rows[0]
  assert.deepEqual([row.amount, row.delivery, row.termsKnown, row.payment.date], [85000, '2026-07-14', true, '2026-08-10'])
  assert.match(f.prompts[1], /फिर से/)
})

test('Hindi list allocation asks by bill amount and takes one spoken choice before the date', async () => {
  const f = fixture(['एक', 'दस अगस्त', 'नहीं', 'नहीं'])
  f.options.language = 'hi-IN'
  const rows = parseStory('- Sharma Garments को 14 जुलाई को ₹85,000 का माल भेजा। शर्त लिखित नहीं थी।\n- ₹20,000 मिल गए Gupta Traders को।\n- 3 सितंबर को ₹35,000 का माल भेजा। शर्त लिखित नहीं थी।')
  await runReview({...f.options, rows})
  assert.match(f.prompts[0], /₹20,000 किस बिल के लिए मिले/)
  assert.match(f.prompts[0], /₹85,000 वाले बिल के लिए 1/)
  assert.doesNotMatch(f.prompts[0], /Gupta|Sharma|2026/)
  assert.match(f.prompts[1], /₹65,000 बकाया/)
  assert.equal(rows[0].payment.date, '2026-08-10')
  assert.equal(rows[1].payment, undefined)
})
