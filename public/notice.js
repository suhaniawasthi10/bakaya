export const money = amount => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2
}).format(amount)

export const displayDate = (value, language = 'en-GB') => new Intl.DateTimeFormat(language, {
  day: 'numeric', month: language === 'hi-IN' ? 'long' : 'short', year: 'numeric', timeZone: 'UTC'
}).format(new Date(value + 'T00:00:00Z'))

export function drafts(buyer, entries, asOf, eligible) {
  const principal = entries.reduce((sum, item) => sum + item.result.principal, 0)
  const interest = entries.reduce((sum, item) => sum + item.result.interest, 0)
  const balance = money(principal + interest)
  const lines = entries.map(({row, result}) =>
    'Delivered ' + displayDate(row.delivery) + ' · invoice ' + money(row.amount) +
    (result.paid ? ' · received ' + money(result.paid) + ' on ' + displayDate(row.payment.date) : '') +
    ' · outstanding principal ' + money(result.principal) +
    ' · due ' + displayDate(result.due) + ' · estimated interest ' + money(result.interest))
  const basis = eligible
    ? 'I request payment under Sections 15 and 16 of the MSMED Act, 2006. The interest shown is an estimate with monthly rests.'
    : 'I request payment under our agreed payment terms. The interest shown uses the annual contract rate entered.'
  const recourse = eligible ? ' If payment remains outstanding, I may file a delayed-payment case on the MSME ODR portal (odr.msme.gov.in).' : ''
  const footer = 'Draft for your review. Not legal advice.'
  return {
    letter: [displayDate(asOf), 'To ' + buyer + ',', 'Subject — Demand for outstanding payment', basis,
      lines.join('\n'), 'Outstanding principal: ' + money(principal) + '\nEstimated interest: ' + money(interest) + '\nTotal requested: ' + balance,
      'Please pay within 15 days of receipt of this notice.' + recourse, '[Name]' + (eligible ? '\n[Udyam No.]' : ''), footer].join('\n\n'),
    whatsapp: buyer + ' जी, दिनांक ' + displayDate(asOf, 'hi-IN') + ' तक बकाया मूलधन ' + money(principal) + ' और अनुमानित ब्याज ' +
      money(interest) + ' है। कृपया यह संदेश मिलने के 15 दिनों के भीतर कुल ' + balance + ' का भुगतान करें। धन्यवाद, [नाम]।'
  }
}
