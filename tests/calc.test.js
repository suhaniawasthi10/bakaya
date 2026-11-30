import test from 'node:test'
import assert from 'node:assert/strict'
import {calculate, totals, utcDate} from '../public/calc.js'

const row = {delivery: '2026-07-14', amount: 85000, writtenDays: null}
const settings = {asOf: '2026-11-30', eligible: true}
const calc = (fields = {}, options = {}) => calculate({...row, ...fields}, {...settings, ...options})

test('no written terms, four whole monthly rests', () => {
  const r = calc()
  assert.equal(r.due, '2026-07-29')
  assert.equal(r.interestStart, '2026-07-30')
  assert.equal(r.overdue, 124)
  assert.equal(r.interest, 4993.90)
})
test('written days use the agreed date up to 45 days', () => {
  assert.equal(calc({writtenDays: 30}).due, '2026-08-13')
  assert.equal(calc({writtenDays: 60}).due, '2026-08-28')
})
test('resolved objection shifts the acceptance and due dates', () => {
  assert.equal(calc({resolved: '2026-07-20'}).due, '2026-08-04')
  assert.throws(() => calc({resolved: '2026-07-13'}))
})
test('on or before due date interest and overdue days are zero', () => {
  for (const asOf of ['2026-07-28', '2026-07-29']) {
    const result = calc({}, {asOf})
    assert.equal(result.overdue, 0)
    assert.equal(result.interest, 0)
  }
})
test('short months use original anniversary, leftover days use 30', () => {
  const r = calc({delivery: '2026-01-15', amount: 100000}, {asOf: '2026-03-01', bankRate: 4})
  assert.equal(r.interestStart, '2026-01-31')
  assert.equal(r.interest, 1033.67)
})
test('ineligible claims use only agreed date and simple contract rate', () => {
  const data = {contractDue: '2026-11-20'}
  assert.equal(calc(data, {eligible: false}).interest, 0)
  const r = calc(data, {eligible: false, contractRate: 12})
  assert.equal(r.statutoryInterest, 0)
  assert.equal(r.contractInterest, 279.45)
  assert.throws(() => calc({}, {eligible: false}))
})
test('invalid calendar dates and invalid input cannot produce a claim', () => {
  assert.throws(() => utcDate('2026-02-29'))
  assert.throws(() => calc({amount: NaN}))
  assert.throws(() => calc({writtenDays: -1}))
  assert.throws(() => calc({}, {bankRate: Infinity}))
})
test('totals sum the per-buyer rounded values', () => {
  const r = calc()
  assert.deepEqual(totals([r, r]), {principal: 170000, interest: 9987.8, claim: 179987.8})
})

test('a principal payment earns interest only until its receipt date', () => {
  const payment = {amount: 20000, assignment: 'confirmed', date: '2026-08-30'}
  const r = calc({payment})
  assert.equal(r.principal, 65000)
  assert.equal(r.paid, 20000)
  assert.equal(r.interest, Math.round((65000 * (1.014375 ** 4 - 1) + 20000 * .014375) * 100) / 100)
  assert.equal(calc({payment}, {asOf: '2026-08-29'}).principal, 85000)
  assert.equal(calc({payment}, {asOf: payment.date}).principal, 65000)
  assert.equal(calc({payment: {...payment, date: '2026-07-20'}}).interest, calc({amount: 65000}).interest)
})
test('contract interest credits the principal from the receipt date', () => {
  const r = calc({contractDue: '2026-11-10', payment: {amount: 20000, assignment: 'confirmed', date: '2026-11-20'}},
    {eligible: false, contractRate: 12})
  assert.equal(r.contractInterest, Math.round((85000 * 10 + 65000 * 10) * .12 / 365 * 100) / 100)
  assert.equal(r.statutoryInterest, 0)
})
test('unknown allocations, invalid amounts and missing receipt dates block calculation', () => {
  const p = {date: '2026-09-01', amount: 20000, assignment: 'confirmed'}
  for (const invalid of [{assignment: 'unsure'}, {amount: 90000}, {amount: -1}, {date: ''}, {multiple: true}]) {
    assert.throws(() => calc({payment: {...p, ...invalid}}))
  }
  assert.equal(calc({payment: {...p, date: '2026-07-15', amount: 85000}}).claim, 0)
})
