export const BANK_RATE = 5.75
const DAY = 86400000

// Reject calendar rollovers such as 31 September before they enter a claim.
export function utcDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Enter a full calendar date.')
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.toISOString().slice(0, 10) !== value) throw new RangeError('Check the calendar date.')
  return date
}

export function addDays(value, days) {
  return new Date(+utcDate(value) + days * DAY).toISOString().slice(0, 10)
}

export function daysBetween(first, last) {
  return (+utcDate(last) - +utcDate(first)) / DAY
}

// Anchor every anniversary to the original day, clamping at the end of short months.
function anniversary(start, months) {
  const year = start.getUTCFullYear()
  const month = start.getUTCMonth() + months
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month, Math.min(start.getUTCDate(), lastDay)))
}

function monthlyInterest(principal, annualRate, startDate, asOf) {
  const start = utcDate(startDate)
  const end = utcDate(asOf)
  if (end <= start) return 0
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12
    + end.getUTCMonth() - start.getUTCMonth()
  if (anniversary(start, months) > end) months--
  const days = (end - anniversary(start, months)) / DAY
  const rate = annualRate / 1200
  return principal * ((1 + rate) ** months * (1 + rate * days / 30) - 1)
}

function rounded(amount) {
  if (!Number.isSafeInteger(Math.round(amount * 100))) throw new RangeError('Amount exceeds calculation range.')
  return Math.round(amount * 100) / 100
}

// A receipt is only credited after the supplier assigns it to this invoice.
export function paymentQuestions(row) {
  if (row.unassigned?.length) return {receiptOwner: "Choose the delivery for the unassigned payment."}
  const p = row.payment
  if (!p) return {}
  if (p.multiple) return {payment: 'Several receipts were mentioned. Reconcile them before estimating this buyer.'}
  if (p.assignment !== 'confirmed') {
    return {payment: 'Was this payment for this bill? This buyer is on hold until confirmed.'}
  }
  const errors = {}
  if (!Number.isFinite(p.amount) || p.amount <= 0 || p.amount > row.amount) {
    errors.paidAmount = 'Enter the amount received for this bill, up to its invoice value.'
  }
  try { utcDate(p.date) } catch { errors.paidDate = 'When did this payment arrive?' }
  return errors
}

export function calculate(row, {asOf, eligible, bankRate = BANK_RATE, contractRate = 0}) {
  const {amount, delivery, resolved, writtenDays, contractDue} = row
  if (typeof eligible !== 'boolean') throw new RangeError('Answer the eligibility questions.')
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError('Enter a positive amount.')
  utcDate(delivery)
  const acceptance = resolved || delivery
  utcDate(acceptance)
  if (acceptance < delivery) throw new RangeError('Resolution must be on or after delivery.')
  const hasTerm = writtenDays != null && writtenDays !== ''
  if (hasTerm && (!Number.isInteger(writtenDays) || writtenDays < 1)) throw new RangeError('Check written days.')
  let due
  if (eligible) due = addDays(acceptance, hasTerm ? Math.min(writtenDays, 45) : 15)
  else {
    utcDate(contractDue)
    due = contractDue
  }
  const rate = eligible ? bankRate : contractRate
  if (!Number.isFinite(rate) || rate < 0) throw new RangeError('Enter a valid annual rate.')
  const interestStart = addDays(due, 1)
  const overdue = Math.max(0, daysBetween(due, asOf))
  const paymentErrors = Object.values(paymentQuestions(row))
  if (paymentErrors.length) throw new RangeError(paymentErrors[0])
  const payment = row.payment
  const paid = payment && payment.date <= asOf ? payment.amount : 0
  const principal = rounded(amount - paid)
  // Estimate the unpaid and repaid portions on the same original anniversary schedule.
  // The repaid portion stops earning interest on the receipt date.
  function estimate(portion, until) {
    if (eligible) return monthlyInterest(portion, bankRate * 3, interestStart, until)
    return portion * contractRate / 100 * Math.max(0, daysBetween(due, until)) / 365
  }
  const interest = rounded(estimate(principal, asOf) + (paid ? estimate(paid, payment.date) : 0))
  return {acceptance, due, interestStart, overdue, statutoryInterest: eligible ? interest : 0,
    contractInterest: eligible ? 0 : interest, interest, principal, paid, claim: rounded(principal + interest)}
}

export function totals(results) {
  const total = {principal: 0, interest: 0, claim: 0}
  for (const result of results) {
    for (const key of Object.keys(total)) total[key] = rounded(total[key] + result[key])
  }
  return total
}
