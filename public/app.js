import {addDays, calculate, totals} from './calc.js'
import {SAMPLE, ENGLISH_SAMPLE, parseStory, questions} from './parser.js'
import {displayDate, drafts, money} from './notice.js'

const el = id => document.getElementById(id)
const node = (tag, text) => {
  const element = document.createElement(tag)
  if (text != null) element.textContent = text
  return element
}
const gateTitles = ['Udyam registered?', 'Registered before the first supply?', 'Micro or small enterprise?']
const answers = [null, null, null]
const eligible = () => !answers.includes(false)
let rows = []
let results = []
let active = 0
let recipients = []
let savedDrafts = new Map()
const fields = [
  ['buyer', 'Buyer', 'text'], ['amount', 'Amount (₹)', 'number'],
  ['delivery', 'Delivery date', 'date'], ['writtenDays', 'Written days', 'number'],
  ['resolved', 'Objection resolved', 'date']
]
el('asOf').value = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Kolkata'}).format(new Date())
for (const [index, title] of gateTitles.entries()) {
  const group = node('fieldset')
  group.append(node('legend', title))
  for (const answer of [true, false]) {
    const button = node('button', answer ? 'Yes' : 'No')
    button.setAttribute('aria-pressed', 'false')
    button.onclick = () => {
      answers[index] = answer
      for (const other of group.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === button))
      el('gateStatus').textContent = !eligible() ? 'MSMED rules may not apply. Showing contract interest only.'
        : answers.includes(null) ? '' : 'Eligible for the MSMED estimate.'
      el('gateStatus').classList.toggle('warning', !eligible())
      el('contractField').hidden = eligible()
      renderReview()
    }
    group.append(button)
  }
  el('gates').append(group)
}
function clearOutputs() {
  results = []
  recipients = []
  savedDrafts.clear()
  el('results').hidden = el('notice').hidden = true
  el('copyStatus').textContent = ''
}
function resetStory() {
  rows = []
  active = 0
  el('review').hidden = true
  el('message').textContent = ''
  clearOutputs()
}
for (const [id, sample] of [['sample', SAMPLE], ['english', ENGLISH_SAMPLE]]) {
  el(id).onclick = () => {
    resetStory()
    el('story').value = sample
    el('story').focus()
  }
}
el('story').addEventListener('input', resetStory)
el('parse').onclick = () => {
  resetStory()
  rows = parseStory(el('story').value)
  if (!rows.length) {
    el('message').textContent = 'Tell us about at least one delivery, or load a sample story.'
    el('story').focus()
    return
  }
  renderReview()
  el('review').scrollIntoView({block: 'start'})
}
function control(caption, action) {
  const button = node('button', caption)
  button.onclick = action
  return button
}
function changeField(index, key, value) {
  const row = rows[index]
  row[key] = value
  if (key === 'writtenDays') row.termsKnown = value != null
  if (key === 'amount') row.confirmAmount = false
  if (key === 'delivery') {
    row.relative = ''
    row.confirmDate = false
  }
  active = index
}
function cellFor(row, index, [key, title, type], errors) {
  const td = node('td')
  td.dataset.label = title
  const input = node('input')
  input.type = type
  input.value = row[key] ?? ''
  input.dataset.field = key
  input.setAttribute('aria-label', title + ', delivery ' + (index + 1))
  if (key === 'writtenDays') {
    input.min = 1
    input.max = eligible() ? 45 : ''
    if (eligible() && row[key] > 45) input.value = 45
    input.placeholder = row.termsKnown ? 'None' : 'Days?'
  }
  if (key === 'amount') { input.min = '0.01'; input.step = '0.01' }
  input.onfocus = () => { active = index }
  input.oninput = () => {
    clearOutputs()
    el('reviewStatus').textContent = 'Finish editing this field to update the estimate.'
  }
  input.onchange = () => {
    const value = type === 'number' ? (input.value === '' ? null : Number(input.value)) : input.value.trim()
    changeField(index, key, value)
    if (key === 'writtenDays' && eligible() && value > 45) {
      row.notes = 'Written term ' + value + ' days. Statutory limit 45 days. ' + row.notes
      row.writtenDays = 45
    }
    renderReview()
  }
  td.append(input)
  if (errors[key]) {
    input.setAttribute('aria-invalid', 'true')
    const prompt = node('small', errors[key])
    prompt.id = 'prompt-' + index + '-' + key
    input.setAttribute('aria-describedby', prompt.id)
    td.append(prompt)
  }
  if (key === 'writtenDays' && !row.termsKnown) td.append(control('No written terms', () => {
    row.writtenDays = null
    row.termsKnown = true
    renderReview()
  }))
  if (key === 'amount' && errors.amount && row.amount > 0) td.append(control('Confirm amount', () => {
    row.confirmAmount = true
    renderReview()
  }))
  if (key === 'delivery' && errors.delivery) {
    if (row.delivery) td.append(control('Confirm date', () => { row.confirmDate = true; renderReview() }))
    if (el('asOf').value && /^(kal|कल)$/iu.test(row.relative)) {
      for (const [label, delta] of [['Yesterday', -1], ['Tomorrow', 1]]) td.append(control(label, () => {
        changeField(index, 'delivery', addDays(el('asOf').value, delta))
        renderReview()
      }))
    }
  }
  return td
}
function renderReview() {
  clearOutputs()
  if (!rows.length) return
  const asOf = el('asOf').value
  const columns = eligible() ? fields : [...fields, ['contractDue', 'Contract due date', 'date']]
  el('review').hidden = false
  el('reviewHead').replaceChildren(...columns.map(([, title]) => node('th', title)))
  el('reviewBody').replaceChildren()
  let issueCount = 0
  for (const [index, row] of rows.entries()) {
    const tr = node('tr')
    tr.dataset.row = index
    const errors = questions(row, asOf, eligible())
    issueCount += Object.keys(errors).length
    for (const column of columns) tr.append(cellFor(row, index, column, errors))
    el('reviewBody').append(tr)
    if (row.notes) {
      const note = node('td', row.notes)
      note.className = 'note'
      note.colSpan = columns.length
      const detail = node('tr')
      detail.append(note)
      el('reviewBody').append(detail)
    }
  }
  const problems = []
  if (answers.includes(null)) problems.push('Answer all three eligibility questions.')
  if (!asOf) problems.push('Choose an as-of date.')
  if (issueCount) problems.push('Review ' + issueCount + (issueCount === 1 ? ' highlighted field.' : ' highlighted fields.'))
  const rate = el(eligible() ? 'bankRate' : 'contractRate').valueAsNumber
  if (!Number.isFinite(rate) || rate < 0) problems.push('Enter a valid interest rate.')
  el('reviewStatus').textContent = problems.join(' ')
  if (problems.length) return
  try {
    results = rows.map(row => calculate(row, {asOf, eligible: eligible(), bankRate: rate, contractRate: rate}))
    showResults(asOf)
  } catch (error) { el('reviewStatus').textContent = error.message }
}
function showResults(asOf) {
  el('results').hidden = false
  const total = totals(results)
  el('resultBasis').textContent = (eligible() ? 'MSMED estimate' : 'Contract estimate') + ' as of ' + displayDate(asOf)
  el('totals').replaceChildren()
  for (const [label, value] of [['Principal', total.principal], ['Estimated interest', total.interest], ['Total claim', total.claim]]) {
    const block = node('div')
    block.append(node('span', label), node('strong', money(value)))
    el('totals').append(block)
  }
  el('resultBody').replaceChildren()
  results.forEach((r, i) => {
    const tr = node('tr')
    for (const value of [rows[i].buyer, displayDate(r.acceptance), displayDate(r.due), displayDate(r.interestStart), r.overdue, money(r.interest)]) tr.append(node('td', value))
    el('resultBody').append(tr)
  })
  recipients = [...new Set(rows.filter((row, i) => results[i].overdue > 0).map(row => row.buyer))]
  if (!recipients.length) { el('reviewStatus').textContent = 'No payments are overdue as of this date.'; return }
  el('recipient').replaceChildren(...recipients.map(name => node('option', name)))
  el('notice').hidden = false
  showDraft()
}
function showDraft() {
  const buyer = el('recipient').value
  if (!savedDrafts.has(buyer)) {
    const entries = rows.map((row, i) => ({row, result: results[i]})).filter(item => item.row.buyer === buyer && item.result.overdue > 0)
    savedDrafts.set(buyer, drafts(buyer, entries, el('asOf').value, eligible()))
  }
  const draft = savedDrafts.get(buyer)
  el('letter').value = draft.letter
  el('whatsapp').value = draft.whatsapp
  el('copyStatus').textContent = ''
}
el('recipient').onchange = showDraft
for (const key of ['letter', 'whatsapp']) el(key).oninput = () => { savedDrafts.get(el('recipient').value)[key] = el(key).value }
for (const key of ['asOf', 'contractRate', 'bankRate']) el(key).addEventListener('input', renderReview)

for (const button of document.querySelectorAll('[data-copy]')) button.onclick = async () => {
  const box = el(button.dataset.copy)
  try {
    await navigator.clipboard.writeText(box.value)
    el('copyStatus').textContent = 'Copied.'
  } catch {
    box.select()
    el('copyStatus').textContent = 'Text selected. Use your device’s Copy command.'
  }
}
for (const button of document.querySelectorAll('[data-download]')) button.onclick = () => {
  const key = button.dataset.download
  const url = URL.createObjectURL(new Blob([el(key).value], {type: 'text/plain;charset=utf-8'}))
  const link = node('a')
  link.href = url
  link.download = 'Bakaya-' + el('recipient').value.replace(/[^\p{L}\p{M}\d -]/gu, '') + '-' + key + '.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
