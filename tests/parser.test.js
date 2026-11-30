import test from 'node:test'
import assert from 'node:assert/strict'
import {parseStory, parseDate, parseAmount, questions, SAMPLE, ENGLISH_SAMPLE} from '../public/parser.js'
import {calculate, totals} from '../public/calc.js'

const asOf = '2026-11-30'
for (const [language, story] of Object.entries({Hinglish: SAMPLE, English: ENGLISH_SAMPLE})) {
  test(language + ' sample produces all three expected claims', () => {
    const rows = parseStory(story)
    assert.deepEqual(rows.map(r => [r.buyer, r.amount, r.delivery, r.writtenDays]), [
      ['Sharma Garments', 85000, '2026-07-14', null],
      ['Gupta Traders', 120000, '2026-09-03', 30],
      ['Kapoor Exports', 95000, '2026-09-20', null]
    ])
    assert.match(rows[0].notes, /Diwali/)
    assert.match(rows[2].notes, /week|hafte/)
    assert.deepEqual(rows.map(r => r.termsKnown), [false, true, true])
    const results = rows.map(r => calculate(r, {asOf, eligible: true}))
    assert.deepEqual(results.map(r => r.due), ['2026-07-29', '2026-10-03', '2026-10-05'])
    assert.deepEqual(results.map(r => r.overdue), [124, 58, 56])
    assert.equal(totals(results).principal, 300000)
  })
}
test('all requested amount forms', () => {
  for (const value of ['85000', '85,000', '₹85,000', '85 hazaar', '85 thousand', '85k', '८५ हज़ार']) {
    assert.equal(parseAmount(value), 85000, value)
  }
  for (const value of ['1 lakh 20 hazaar', '1 lakh 20 thousand', '१ लाख २० हजार', '1,20,000']) {
    assert.equal(parseAmount(value), 120000, value)
  }
})
test('supported dates and invalid calendars', () => {
  for (const date of ['14 July', '14th July', 'July 14', '14/07', '14-07-2026', '१४ जुलाई', '14 julai']) {
    assert.equal(parseDate(date), '2026-07-14', date)
  }
  for (const date of ['31 February', '14/13', '14/07/26', '1 July or 2 July', 'unknown']) assert.equal(parseDate(date), null)
})
test('relative, missing, dubious and conflicting fields prompt for review', () => {
  const [row] = parseStory('Sharma ko kal 900 ka maal gaya')
  assert.equal(row.delivery, null)
  assert.match(questions(row, asOf).delivery, /kal/)
  assert.ok(questions(row, asOf).amount)
  assert.ok(questions(row, asOf).writtenDays)
  for (const field of ['1 July 2023', '1 January 2027']) {
    assert.ok(questions({...row, delivery: parseDate(field)}, asOf).delivery)
  }
  const [missing] = parseStory('sent goods worth 10000')
  assert.ok(questions(missing, asOf).buyer)
  assert.ok(questions(missing, asOf).delivery)
  assert.equal(parseAmount('85,00'), null)
  assert.equal(parseAmount('85000 or 90000'), null)
  assert.equal(parseStory('A ko 12/13 ka maal diya')[0].amount, null)
})
test('Devanagari buyers, written days and new buyer after aur', () => {
  const rows = parseStory('शर्मा गारमेंट्स को १४ जुलाई को ८५ हज़ार का माल भेजा, लिखित ३० दिन और गुप्ता को ३ सितंबर को १ लाख का माल भेजा।')
  assert.equal(rows.length, 2)
  assert.deepEqual([rows[0].buyer, rows[0].delivery, rows[0].amount, rows[0].writtenDays],
    ['शर्मा गारमेंट्स', '2026-07-14', 85000, 30])
  assert.equal(rows[1].amount, 100000)
})
test('a dated promise stays in notes and cannot supply a missing delivery date', () => {
  const [r] = parseStory('Sharma ko 85 hazaar ka maal gaya, bole 21 July ko denge.')
  assert.equal(r.delivery, null)
  assert.match(r.notes, /21 July/)
})
test('unreadable years, unsupported currency and invoice dates request clarification', () => {
  for (const value of ['2025-07-03', '14/07/unknown', '14/07/2026/2']) assert.equal(parseDate(value), null)
  assert.equal(parseAmount('85000 dollars'), null)
  assert.equal(parseAmount('1 crore'), null)
  const [r] = parseStory('A1 Garments ko 85000 ka maal gaya, invoice dated 14 July.')
  assert.equal(r.buyer, 'A1 Garments')
  assert.equal(r.delivery, null)
  const [withYear] = parseStory('I sent Gupta Traders goods worth 85000 on July 14, 2025, nothing in writing.')
  assert.equal(withYear.delivery, '2025-07-14')
})
test('invoice and received money stay separate, including a separate buyer statement', () => {
  for (const [story, buyer] of [
    ['Sharma ka bill ₹85,000 tha, ₹20,000 mil gaye.', 'Sharma'],
    ['I delivered goods worth 85,000 rupees to Patel Textiles on 14 July. Nothing in writing. They said 20,000 is already paid.', 'Patel Textiles'],
    ['मैंने पटेल टेक्सटाइल्स को १४ जुलाई को ८५ हजार का माल भेजा, बीस हजार मिल गए।', 'पटेल टेक्सटाइल्स'],
    ['Patel ko 14 July ko 85 hazaar ka maal bheja aur bees hazaar aaye the.', 'Patel']
  ]) {
    const rows = parseStory(story)
    assert.equal(rows.length, 1, story)
    assert.equal(rows[0].buyer, buyer)
    assert.equal(rows[0].amount, 85000)
    assert.equal(rows[0].payment.amount, 20000)
    assert.equal(rows[0].payment.assignment, 'pending')
    assert.ok(questions(rows[0], asOf).payment)
  }
})
test('separate dates and separate buyers, with holds for multiple receipts', () => {
  const text = 'I sent Patel goods worth 85,000 on July 14. They paid 20,000 on August 2.'
  const [p, g] = parseStory(text + ' Gupta Traders ko 3 July ko 42 hazaar ka maal gaya.')
  assert.equal(p.delivery, '2026-07-14')
  assert.equal(p.payment.date, '2026-08-02')
  assert.equal(g.payment, undefined)
  assert.ok(parseStory(text + ' They paid 5,000 on August 10.')[0].payment.multiple)
  assert.equal(parseStory(text.replace('They paid', 'They have not paid'))[0].payment, undefined)
})
test('a missing pause before a receipt keeps the invoice and receipt distinct', () => {
  const [r] = parseStory('Sharma ko 14 July ko 85 hazaar ka maal gaya 20 hazaar mil gaye')
  assert.equal(r.amount, 85000)
  assert.equal(r.payment.amount, 20000)
  assert.equal(r.payment.multiple, false)
  assert.equal(r.delivery, '2026-07-14')
})
test('a compound receipt cannot silently lose the lakh portion', () => {
  assert.equal(parseAmount('one lakh twenty thousand'), 120000)
  assert.equal(parseAmount('एक लाख बीस हजार'), 120000)
  assert.equal(parseAmount('several lakh twenty thousand'), null)
})

test('Rs. in dictated invoices and receipts does not create phantom deliveries', () => {
  const story = 'I sent Sharma Garments goods worth Rs. 85,000 on 14 July, nothing in writing. They paid Rs. 20,000. I sent Gupta Traders goods worth Rs.35,000 on 3 September, nothing in writing.'
  const rows = parseStory(story)
  assert.deepEqual(rows.map(r => [r.buyer, r.amount, r.delivery, r.termsKnown, r.payment?.amount]), [
    ['Sharma Garments', 85000, '2026-07-14', true, 20000],
    ['Gupta Traders', 35000, '2026-09-03', true, undefined]
  ])
})
test('Hindi terms dictated in separate sentences stay with the named deliveries', () => {
  const story = 'Sharma Garments को चौदह जुलाई को पचासी हज़ार रुपये का माल भेजा। भुगतान की शर्तें मौखिक थीं। 20,000 मिल गए। Gupta Traders को तीन सितंबर को पैंतीस हज़ार का माल भेजा। कोई लिखित शर्त नहीं थी।'
  assert.deepEqual(parseStory(story).map(r => [r.buyer, r.amount, r.delivery, r.termsKnown, r.payment?.amount]), [
    ['Sharma Garments', 85000, '2026-07-14', true, 20000], ['Gupta Traders', 35000, '2026-09-03', true, undefined]
  ])
})

test('explicit payer resolves across deliveries, including a receipt preceding its invoice', () => {
  const bills = 'Sharma Garments ko 14 July ko 85000 ka maal gaya. Gupta Traders ko 3 September ko 35000 ka maal gaya.'
  for (const receipt of ['Sharma Garments paid 20000 on 10 August.', 'Sharma Garments से 20000 मिले।']) {
    for (const story of [bills + ' ' + receipt, receipt + ' ' + bills]) {
      const rows = parseStory(story)
      assert.deepEqual(rows.map(r => r.payment?.amount), [20000, undefined])
      assert.ok(questions(rows[0], asOf).payment)
    }
  }
})

test('unclear payer and repeated invoices hold candidate notices until allocation', async () => {
  const {assignReceipt} = await import('../public/parser.js')
  const bills = 'Sharma ko 14 July ko 85000 ka maal gaya. Gupta ko 3 September ko 35000 ka maal gaya.'
  for (const story of [bills + ' They paid 20000.', bills + ' Patel paid 20000.', bills.replace('Gupta', 'Sharma') + ' Sharma paid 20000.']) {
    const rows = parseStory(story)
    assert.ok(rows.every(row => questions(row, asOf).receiptOwner))
    assert.throws(() => calculate(rows[1], {asOf, eligible: true}), /unassigned/)
    assert.ok(assignReceipt(rows, rows[0].unassigned[0], 0))
    assert.equal(rows[0].payment.amount, 20000)
    assert.equal(rows[1].payment, undefined)
    assert.ok(rows.every(row => !questions(row, asOf).receiptOwner))
  }
})

test('natural Hindi dictation with separate terms and receipt produces two invoices', () => {
  const story = 'शर्मा गारमेंट्स को चौदह जुलाई को पचासी हज़ार रुपये का माल भेजा। शर्तें लिखित नहीं थीं। बीस हज़ार रुपये मिल गए। गुप्ता ट्रेडर्स को तीन सितंबर को पैंतीस हज़ार रुपये का माल भेजा। शर्तें लिखित नहीं थीं।'
  assert.deepEqual(parseStory(story).map(r => [r.buyer, r.amount, r.delivery, r.termsKnown, r.payment?.amount]), [
    ['शर्मा गारमेंट्स', 85000, '2026-07-14', true, 20000],
    ['गुप्ता ट्रेडर्स', 35000, '2026-09-03', true, undefined]
  ])
})

test('Flow list with a misplaced buyer heading preserves two deliveries and asks which bill was paid', () => {
  const rows = parseStory(`- Sharma Garments को 14 जुलाई को ₹85,000 का माल भेजा। शर्त लिखित नहीं थी।
- ₹20,000 मिल गए Gupta Traders को।
- 3 सितंबर को ₹35,000 का माल भेजा। शर्त लिखित नहीं थी।`)
  assert.deepEqual(rows.map(r => [r.buyer, r.delivery, r.amount, r.termsKnown]), [
    ['Sharma Garments', '2026-07-14', 85000, true], ['Gupta Traders', '2026-09-03', 35000, true]
  ])
  const receipt = rows[0].unassigned[0]
  assert.equal(receipt.payment.amount, 20000)
  assert.equal(receipt, rows[1].unassigned[0])
  assert.ok(rows.every(r => !r.payment && questions(r, asOf).receiptOwner))
})
