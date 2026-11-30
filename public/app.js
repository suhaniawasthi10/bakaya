import {runReview} from './review.js'
import {createVoice, parseCommand} from './voice.js'
import {dictateWithWispr, isClientToken} from './wispr.js'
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
let listening = ''
let voiceTarget = 'voiceStatus'
let externalTurn = null
let finishRecording = null
const provider = () => el('voiceInput').value
function showListening(mode) {
  listening = mode
  const label = {desktop: 'Dictate with Flow', api: 'Record with Wispr', browser: 'Bol kar likho'}
  el('dictate').textContent = mode === 'story' ? (provider() === 'api' ? 'Finish recording' : 'Stop listening') : label[provider()]
  el('command').textContent = mode === 'command' ? 'Stop listening' : 'Speak command'
}
const voice = createVoice(updateVoiceStatus, showListening)
function cancelInput() {
  externalTurn?.abort()
  externalTurn = null
  finishRecording = null
  el('flowReply').hidden = true
  el('replyText').value = ''
  voice.stop()
}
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
  el('results').hidden = el('notice').hidden = true
  el('copyStatus').textContent = ''
}
function resetStory() {
  stopGuidedReview()
  el('guidedStatus').textContent = ''
  savedDrafts.clear()
  rows = []
  active = 0
  el('review').hidden = true
  el('rowVoiceStatus').textContent = ''
  el('message').textContent = ''
  clearOutputs()
}
for (const [id, sample] of [['sample', SAMPLE], ['english', ENGLISH_SAMPLE]]) {
  el(id).onclick = () => {
    cancelInput()
    resetStory()
    el('story').value = sample
    el('story').focus()
  }
}
el('story').addEventListener('input', resetStory)
el('parse').onclick = () => {
  cancelInput()
  resetStory()
  rows = parseStory(el('story').value)
  if (!rows.length) {
    el('message').textContent = 'Tell us about at least one delivery, or load a sample story.'
    el('story').focus()
    return
  }
  renderReview()
  el('review').scrollIntoView({block: 'start'})
  const first = rows.findIndex(row => Object.keys(questions(row, el('asOf').value, eligible())).length)
  if (first >= 0) {
    selectRow(first)
    readRow()
    el('guidedStatus').textContent = 'Choose Review by voice to answer the questions.'
  }
}
function control(caption, action) {
  const button = node('button', caption)
  button.onclick = action
  return button
}
function changeField(index, key, value) {
  const row = rows[index]
  row[key] = value
  row.rejected = false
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
  input.onfocus = () => selectRow(index)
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
function paymentReview(row, index, columnCount, errors) {
  const p = row.payment
  const tr = node('tr')
  const td = node('td')
  td.colSpan = columnCount
  td.className = 'receipt'
  tr.append(td)
  td.append(node('strong', 'Payment for ' + (row.buyer || 'this buyer')))
  if (p.text) td.append(node('p', '“' + p.text + '”'))
  if (p.multiple) {
    td.append(node('p', errors.payment))
    return tr
  }
  const label = p.amount ? money(p.amount) : 'this payment'
  td.append(node('p', 'Was ' + label + ' for this bill?'))
  const choices = node('div')
  choices.className = 'buttons'
  for (const [caption, assignment] of [['Yes, this bill', 'confirmed'], ['Unsure / another bill', 'unsure']]) {
    const button = control(caption, () => {
      active = index
      rowAction('assignPayment', assignment)
    })
    button.setAttribute('aria-pressed', String(p.assignment === assignment))
    choices.append(button)
  }
  td.append(choices)
  td.append(node('p', 'Use Speak command to answer “yes” or “unsure”.'))
  if (p.assignment !== 'confirmed') {
    td.append(node('small', p.assignment === 'unsure' ? 'Buyer on hold. Other buyers can continue.' : errors.payment))
    return tr
  }
  for (const [key, caption, type, issue] of [
    ['amount', 'Amount received (₹)', 'number', errors.paidAmount],
    ['date', 'Payment received on', 'date', errors.paidDate]
  ]) {
    const field = node('label', caption)
    const input = node('input')
    input.type = type
    if (type === 'number') { input.min = '0.01'; input.step = '0.01' }
    input.value = p[key] ?? ''
    input.dataset.field = key === 'date' ? 'paidDate' : 'paidAmount'
    input.onfocus = () => selectRow(index)
    input.oninput = clearOutputs
    input.onchange = () => {
      p[key] = type === 'date' ? input.value : input.valueAsNumber
      renderReview()
    }
    field.append(input)
    if (issue) {
      input.setAttribute('aria-invalid', 'true')
      field.append(node('small', issue))
    }
    td.append(field)
  }
  td.append(node('p', 'You can also say “payment date 10 August” or “received 20 thousand”.'))
  if (row.amount > 0 && !errors.paidAmount) {
    td.append(node('strong', 'Principal after payment: ' + money(row.amount - p.amount)))
  }
  return tr
}

function buyerKey(row) {
  return row.buyer.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-IN')
}
function renderReview() {
  clearOutputs()
  if (!rows.length) return
  const asOf = el('asOf').value
  const columns = eligible() ? fields : [...fields, ['contractDue', 'Contract due date', 'date']]
  el('review').hidden = false
  el('reviewHead').replaceChildren(...columns.map(([, title]) => node('th', title)))
  el('reviewBody').replaceChildren()
  const incompleteBuyers = new Set()
  const hasReceipts = rows.some(row => row.payment)
  for (const [index, row] of rows.entries()) {
    const tr = node('tr')
    tr.dataset.row = index
    const errors = questions(row, asOf, eligible())
    if (Object.keys(errors).length || row.rejected) incompleteBuyers.add(buyerKey(row))
    for (const column of columns) tr.append(cellFor(row, index, column, errors))
    el('reviewBody').append(tr)
    if (row.payment) el('reviewBody').append(paymentReview(row, index, columns.length, errors))
    if (row.notes) {
      const note = node('td', row.notes)
      note.className = 'note'
      note.colSpan = columns.length
      const detail = node('tr')
      detail.append(note)
      el('reviewBody').append(detail)
    }
  }
  selectRow(active)
  el('rowVoiceStatus').textContent = ''
  const problems = []
  if (answers.includes(null)) problems.push('Answer all three eligibility questions.')
  if (!asOf) problems.push('Choose an as-of date.')
  if (incompleteBuyers.size && (!hasReceipts || incompleteBuyers.has(''))) problems.push('Resolve the highlighted questions or correct the row marked Galat.')
  const rate = el(eligible() ? 'bankRate' : 'contractRate').valueAsNumber
  if (!Number.isFinite(rate) || rate < 0) problems.push('Enter a valid interest rate.')
  el('reviewStatus').textContent = problems.join(' ')
  if (problems.length) return
  try {
    const held = rows.filter(row => incompleteBuyers.has(buyerKey(row)))
    if (held.length) {
      const names = [...new Set(held.map(row => row.buyer))].join(', ')
      el('reviewStatus').textContent = 'On hold: ' + names + '. Their deliveries are excluded from totals and notices.'
    }
    results = rows.map(row => incompleteBuyers.has(buyerKey(row)) ? null :
      calculate(row, {asOf, eligible: eligible(), bankRate: rate, contractRate: rate}))
    if (results.some(Boolean)) showResults(asOf, held.length > 0)
  } catch (error) { el('reviewStatus').textContent = error.message }
}
function showResults(asOf, hasHolds) {
  el('results').hidden = false
  const total = totals(results.filter(Boolean))
  el('resultBasis').textContent = (eligible() ? 'MSMED estimate' : 'Contract estimate') + ' as of ' + displayDate(asOf) + (hasHolds ? ' · confirmed buyers only' : '')
  el('totals').replaceChildren()
  for (const [label, value] of [['Principal', total.principal], ['Estimated interest', total.interest], ['Total claim', total.claim]]) {
    const block = node('div')
    block.append(node('span', label), node('strong', money(value)))
    el('totals').append(block)
  }
  el('resultBody').replaceChildren()
  results.forEach((r, i) => {
    if (!r) return
    const tr = node('tr')
    for (const value of [rows[i].buyer, displayDate(r.acceptance), displayDate(r.due), displayDate(r.interestStart), r.overdue, money(r.interest), money(r.principal)]) tr.append(node('td', value))
    el('resultBody').append(tr)
  })
  recipients = [...new Set(rows.filter((row, i) => results[i]?.overdue > 0 && results[i].claim > 0).map(row => row.buyer))]
  if (!recipients.length) { el('reviewStatus').textContent += ' No overdue amount to request for the reviewed deliveries.'; return }
  el('recipient').replaceChildren(...recipients.map(name => node('option', name)))
  el('notice').hidden = false
  showDraft()
}
function showDraft() {
  const buyer = el('recipient').value
  const entries = rows.map((row, i) => ({row, result: results[i]})).filter(item => item.row.buyer === buyer && item.result?.overdue > 0 && item.result.claim > 0)
  const generated = drafts(buyer, entries, el('asOf').value, eligible())
  let draft = savedDrafts.get(buyer)
  if (!draft || draft.original !== generated.letter) {
    draft = {...generated, original: generated.letter}
    savedDrafts.set(buyer, draft)
  }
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

function updateVoiceStatus(message) {
  const status = el(voiceTarget)
  if (message != null) status.textContent = message
  else if (status.textContent.startsWith('Listening')) status.textContent = ''
}
function selectRow(index) {
  active = index
  for (const tr of el('reviewBody').querySelectorAll('[data-row]')) {
    tr.classList.toggle('current', Number(tr.dataset.row) === active)
    tr.classList.toggle('rejected', Boolean(rows[Number(tr.dataset.row)].rejected))
  }
  el('addPayment').hidden = Boolean(rows[index].payment)
  el('rowName').textContent = 'Delivery ' + (index + 1) + ' of ' + rows.length + ' · ' + (rows[index].buyer || 'Unnamed buyer')
}
function readRow() {
  cancelInput()
  const row = rows[active]
  const hindi = el('language').value === 'hi-IN'
  const issues = questions(row, el('asOf').value, eligible())
  let prompt = Object.values(issues).join(' ')
  if (hindi) {
    const messages = {buyer: 'खरीदार का नाम क्या है?', amount: 'रकम कितनी थी? कृपया पुष्टि करें।',
      delivery: row.relative ? row.relative + ' से आपका मतलब कौन सी तारीख है?' : 'माल कब गया था? तारीख की पुष्टि करें।',
      writtenDays: 'क्या भुगतान के दिन लिखित में तय हुए थे?', resolved: 'आपत्ति किस दिन दूर हुई?', contractDue: 'भुगतान की तय तारीख क्या थी?'}
    prompt = Object.keys(issues).map(key => messages[key]).join(' ')
  }
  const p = row.payment
  let paymentSpeech = ''
  if (p?.multiple) paymentSpeech = hindi ? 'कई भुगतान हैं। पहले उनका मिलान करें।' : issues.payment
  else if (p && p.assignment !== 'confirmed') paymentSpeech = (p.amount ? money(p.amount) : '') +
    (hindi ? ' का भुगतान इसी बिल के लिए था? हाँ या पता नहीं कहें।' : ' payment. Was it for this bill? Say yes or unsure.')
  else if (p) {
    if (!row.amount || issues.paidAmount) paymentSpeech = hindi ? 'इस बिल के लिए कितनी रकम मिली?' : issues.paidAmount
    else paymentSpeech = (hindi ? 'भुगतान के बाद बकाया मूलधन ' : 'Principal after payment ') + money(row.amount - p.amount) + '. ' +
      (issues.paidDate ? (hindi ? 'भुगतान किस तारीख को मिला?' : issues.paidDate) : displayDate(p.date))
  }
  // Keep the receipt question last so a short spoken answer has a clear referent.
  if (!hindi) prompt = Object.entries(issues).filter(([key]) => !['payment','paidAmount','paidDate'].includes(key)).map(([,value]) => value).join(' ')
  const parts = [row.buyer, row.amount ? money(row.amount) : '', row.delivery ? displayDate(row.delivery) : '',
    row.termsKnown ? (row.writtenDays ? row.writtenDays + (hindi ? ' दिन लिखित।' : ' written days.') : (hindi ? 'कोई लिखित शर्त नहीं।' : 'No written terms.')) : '',
    row.resolved ? (hindi ? 'आपत्ति दूर हुई ' : 'Objection resolved ') + displayDate(row.resolved) : '',
    !eligible() && row.contractDue ? displayDate(row.contractDue) : '', prompt, paymentSpeech, p && (issues.payment || issues.paidDate || issues.paidAmount) ? '' : 'Sahi hai?']
  voiceTarget = 'rowVoiceStatus'
  el(voiceTarget).textContent = Object.values(issues).join(' ') || 'Sahi hai?'
  voice.speak(parts.filter(Boolean).join(' '), el('language').value)
}
function rowAction(action, value) {
  const row = rows[active]
  cancelInput()
  voiceTarget = 'rowVoiceStatus'
  if (['assignPayment', 'paidDate', 'paidAmount'].includes(action)) {
    if (!row.payment || row.payment.multiple) return
    if (action === 'assignPayment') row.payment.assignment = value
    else if (row.payment.assignment === 'confirmed') row.payment[action === 'paidDate' ? 'date' : 'amount'] = value
    renderReview()
    readRow()
    return
  }
  if (action === 'next') { selectRow((active + 1) % rows.length); readRow(); return }
  if (action === 'accept') {
    const issues = questions(row, el('asOf').value, eligible())
    if (Object.keys(issues).length) { readRow(); return }
    row.rejected = false
    renderReview()
    if (active + 1 < rows.length) { selectRow(active + 1); readRow() }
    else el(voiceTarget).textContent = 'Last delivery confirmed.'
    return
  }
  if (action === 'edit') {
    row.rejected = true
    renderReview()
    el('reviewBody').querySelector('[data-row="' + active + '"] input').focus()
    el(voiceTarget).textContent = 'Edit a field or speak a correction. Choose Sahi to accept the current values.'
    return
  }
  if (action === 'noTerms') {
    row.writtenDays = null
    row.termsKnown = true
    row.rejected = false
  } else changeField(active, action, value)
  renderReview()
  readRow()
}
let reviewSession = null
function desktopReply(signal) {
  const form = el('flowReply')
  const input = el('replyText')
  form.hidden = false
  input.value = ''
  input.focus()
  return new Promise((resolve, reject) => {
    function submit(event) {
      event.preventDefault()
      if (!input.value.trim()) return
      const reply = input.value.trim()
      cleanup()
      resolve(reply)
    }
    function cleanup() {
      form.removeEventListener('submit', submit)
      signal.removeEventListener('abort', abort)
      form.hidden = true
      input.value = ''
    }
    function abort() { cleanup(); reject(signal.reason) }
    form.addEventListener('submit', submit)
    signal.addEventListener('abort', abort, {once: true})
  })
}

async function externalReply(mode, language, sessionSignal) {
  cancelInput()
  const turn = new AbortController()
  externalTurn = turn
  const signal = sessionSignal ? AbortSignal.any([turn.signal, sessionSignal]) : turn.signal
  signal.throwIfAborted()
  const status = el(mode === 'review' ? 'guidedStatus' : voiceTarget)
  const question = mode === 'review' ? status.textContent.split(' · ').slice(1).join(' · ') : ''
  const phase = text => { status.textContent = [text, question].filter(Boolean).join(' · ') }
  const token = el('clientToken').value.trim()
  try {
    if (provider() === 'desktop') {
      phase('Use your Flow shortcut, then choose Use answer')
      return await desktopReply(signal)
    }
    phase('Opening microphone for Wispr')
    const text = await dictateWithWispr({token, language, signal, short: mode !== 'story',
      ready(finish) {
        finishRecording = finish
        showListening(mode)
        phase(mode === 'story' ? 'Recording for Wispr. Choose Finish recording when done.' : 'Listening for Wispr')
      },
      processing() {
        finishRecording = null
        showListening('')
        if (mode === 'story') el('dictate').textContent = 'Cancel transcription'
        if (mode === 'command') el('command').textContent = 'Cancel transcription'
        phase('Transcribing with Wispr')
      }})
    signal.throwIfAborted()
    if (mode !== 'review') phase(text ? 'Transcribed by Wispr Flow.' : 'Wispr returned an empty transcript. Try again.')
    return text
  } finally {
    if (externalTurn === turn) {
      externalTurn = null
      finishRecording = null
      showListening('')
    }
  }
}

function stopGuidedReview() {
  if (!reviewSession) return
  reviewSession.abort()
  cancelInput()
  reviewSession = null
  el('guidedReview').textContent = 'Review by voice'
  el('guidedReview').setAttribute('aria-pressed', 'false')
  el('guidedStatus').textContent = 'Voice review stopped.'
}
el('guidedReview').onclick = async () => {
  if (reviewSession) { stopGuidedReview(); return }
  const rate = el(eligible() ? 'bankRate' : 'contractRate').valueAsNumber
  if (answers.includes(null) || !el('asOf').value || !Number.isFinite(rate) || rate < 0) {
    el('guidedStatus').textContent = el('reviewStatus').textContent
    return
  }
  cancelInput()
  const session = new AbortController()
  reviewSession = session
  const language = el('language').value
  el('guidedReview').textContent = 'Stop review'
  el('guidedReview').setAttribute('aria-pressed', 'true')
  el('rowVoiceStatus').textContent = ''
  let message
  try {
    message = await runReview({rows, startIndex: active, language, signal: session.signal,
      audio: {speakAndWait: voice.speakAndWait, listenOnce: provider() === 'browser' ? voice.listenOnce
        : (lang, signal) => externalReply('review', lang, signal)}, issuesFor: row => questions(row, el('asOf').value, eligible()),
      select: selectRow, refresh: renderReview,
      status: (phase, text) => { el('guidedStatus').textContent = phase + ' · ' + text },
      draftFor: buyer => {
        if (el('notice').hidden || !recipients.includes(buyer)) return null
        el('recipient').value = buyer
        showDraft()
        return el(language === 'hi-IN' ? 'whatsapp' : 'letter').value
      }
    })
  } catch (error) {
    message = 'Voice review paused. ' + error.message
  } finally {
    if (reviewSession === session) {
      stopGuidedReview()
      el('guidedStatus').textContent = message
    }
  }
}

// Manual controls immediately take ownership of the visible row and microphone.
function manualReview(event) {
  if (event.target.closest('#flowReply')) return
  if (event.target.id !== 'guidedReview' && event.target.closest('input, select, textarea, button')) stopGuidedReview()
  if (externalTurn && event.target.closest('input, select, textarea, button') && !['dictate','command','guidedReview'].includes(event.target.id)) cancelInput()
}
for (const event of ['click', 'focusin', 'input', 'change']) document.addEventListener(event, manualReview, true)
function stopAll() { stopGuidedReview(); cancelInput() }
document.addEventListener('keydown', event => { if (event.key === 'Escape') stopAll() })
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAll() })
window.addEventListener('pagehide', stopAll)

function configureInput() {
  const mode = provider()
  el('clientSetup').hidden = mode !== 'api'
  if (mode !== 'api') el('clientToken').value = ''
  const canRecord = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && window.OfflineAudioContext && window.AudioContext)
  const hint = {
    desktop: 'Click Dictate with Flow, use your desktop Flow shortcut to speak, then choose Banao. Use the same shortcut for review answers.',
    api: canRecord ? 'Enter a Wispr client token. Recordings for stories and review answers go to Wispr for transcription.' : 'Wispr recording needs a microphone-capable browser on localhost or HTTPS.',
    browser: voice.available ? 'The browser microphone handles stories and spoken review answers.' : 'Browser speech recognition is unavailable. Choose desktop Flow or type.'
  }
  el('inputHint').textContent = hint[mode]
  const available = mode === 'desktop' || (mode === 'api' ? canRecord && isClientToken(el('clientToken').value.trim()) : voice.available)
  if (mode === 'api' && el('clientToken').value && !isClientToken(el('clientToken').value.trim())) {
    el('inputHint').textContent = 'Paste a client JWT generated for this session. Keep the organization key in your terminal.'
  }
  el('dictate').disabled = el('command').disabled = !available
  el('guidedReview').disabled = !available || !window.speechSynthesis || !window.SpeechSynthesisUtterance
  showListening('')
}
el('voiceInput').onchange = () => { stopAll(); el('voiceStatus').textContent = ''; configureInput() }
el('clientToken').oninput = configureInput
configureInput()

function listenFor(mode, onText) {
  const lang = el('language').value
  if (provider() === 'browser') { voice.listen(mode, lang, onText); return }
  externalReply(mode, lang).then(onText).catch(error => {
    if (error.name !== 'AbortError') updateVoiceStatus(error.message + ' You can also type.')
  })
}
el('dictate').onclick = () => {
  if (provider() === 'desktop') { cancelInput(); el('story').focus(); return }
  if (finishRecording && listening === 'story') { finishRecording(); return }
  if (listening === 'story' || externalTurn) { cancelInput(); el('voiceStatus').textContent = ''; return }
  voiceTarget = 'voiceStatus'
  listenFor('story', text => {
    if (!text) return
    el('story').value = [el('story').value.trim(), text].filter(Boolean).join(' ')
    resetStory()
  })
}
el('read').onclick = readRow
el('addPayment').onclick = () => {
  const row = rows[active]
  if (!row.payment) row.payment = {assignment: 'pending', amount: null, date: ''}
  renderReview()
  readRow()
}
for (const [id, action] of [['accept', 'accept'], ['edit', 'edit'], ['next', 'next']]) {
  el(id).onclick = () => rowAction(action)
}
el('command').onclick = () => {
  voiceTarget = 'rowVoiceStatus'
  if (finishRecording && listening === 'command') { finishRecording(); return }
  if (listening === 'command' || externalTurn) { cancelInput(); el(voiceTarget).textContent = ''; return }
  const targetRow = rows[active]
  listenFor('command', transcript => {
    if (!rows[active] || rows[active] !== targetRow) return
    const command = parseCommand(transcript, targetRow.payment)
    if (command) rowAction(command.action, command.value)
    else el(voiceTarget).textContent = 'Unrecognised command: “' + transcript + '”. Edit the row or try again.'
  })
}
el('summary').onclick = () => {
  const total = totals(results.filter(Boolean))
  const text = el('language').value === 'hi-IN'
    ? 'मूलधन ' + money(total.principal) + '। ब्याज ' + money(total.interest) + '। कुल दावा ' + money(total.claim)
    : 'Principal ' + money(total.principal) + '. Estimated interest ' + money(total.interest) + '. Total claim ' + money(total.claim)
  voiceTarget = 'reviewStatus'
  const partial = results.includes(null) ? (el('language').value === 'hi-IN' ? 'केवल जाँचे हुए खरीदार। ' : 'Confirmed buyers only. ') : ''
  voice.speak(partial + text, el('language').value)
}
