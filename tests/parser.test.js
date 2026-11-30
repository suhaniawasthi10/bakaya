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
