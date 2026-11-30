import {askWithAudio, runReview} from './review.js'
import {createVoice, parseCommand} from './voice.js'
import {dictateWithWispr, isClientToken} from './wispr.js'
import {addDays, calculate, totals} from './calc.js'
import {SAMPLE, ENGLISH_SAMPLE, HINDI_FLOW_SAMPLE, parseStory, assignReceipt, questions} from './parser.js'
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
let parsedStory = ''
let results = []
let active = 0
let listening = ''
let voiceTarget = 'voiceStatus'
let externalTurn = null
let finishRecording = null
const provider = () => el('voiceInput').value
const phrase = (english, hindi) => el('language').value === 'hi-IN' ? hindi : english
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
function storyChanged() {
  stopGuidedReview()
  const changed = Boolean(rows.length && el('story').value.trim() !== parsedStory)
  el('parse').textContent = changed ? 'Replace reviewed ledger' : 'Banao →'
  el('restoreStory').hidden = !changed
  el('guidedStatus').textContent = el('rowVoiceStatus').textContent = ''
  el('message').textContent = changed ? 'Your reviewed ledger is saved in this tab. Replacing it starts a new review and clears its draft edits.' : ''
  if (changed || !rows.length) {
    el('review').hidden = true
    clearOutputs()
  } else renderReview()
}
el('restoreStory').onclick = () => {
  el('story').value = parsedStory
  storyChanged()
}
for (const [id, sample] of [['sample', SAMPLE], ['english', ENGLISH_SAMPLE], ['hindiSample', HINDI_FLOW_SAMPLE]]) {
  el(id).onclick = () => {
    cancelInput()
    el('story').value = sample
    storyChanged()
    el('story').focus()
  }
}
el('story').addEventListener('input', storyChanged)
el('parse').onclick = () => {
  cancelInput()
  stopGuidedReview()
  const story = el('story').value.trim()
  if (!rows.length || story !== parsedStory) {
    const parsed = parseStory(story)
    if (!parsed.length) {
      el('message').textContent = 'Tell us about at least one delivery, or load a sample story.'
      el('story').focus()
      return
    }
    rows = parsed
    parsedStory = story
    savedDrafts.clear()
    active = 0
    const first = rows.findIndex(row => Object.keys(questions(row, el('asOf').value, eligible())).length)
    if (first >= 0) active = first
  }
  storyChanged()
  el('review').scrollIntoView({block: 'start'})
  if (el('autoReview').checked && !el('guidedReview').disabled) {
    startGuidedReview()
  } else if (Object.keys(questions(rows[active], el('asOf').value, eligible())).length) {
    el('guidedStatus').textContent = phrase('Edit the highlighted fields or choose Review by voice.', 'चुने हुए खाने भरें या बोलकर समीक्षा शुरू करें।')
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
  td.append(node('p', phrase('Was ' + label + ' for this bill?', 'क्या ' + (p.amount ? label : 'यह भुगतान') + ' इसी बिल के लिए था?')))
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
  td.append(node('p', phrase('Use Speak command to answer “yes” or “unsure”.', 'बोलकर जवाब दें: “हाँ” या “पता नहीं”।')))
  if (p.assignment !== 'confirmed') {
    td.append(node('small', p.assignment === 'unsure' ? phrase('Buyer on hold. Other buyers can continue.', 'इस खरीदार का नोटिस रोक दिया है। बाकी खरीदारों की समीक्षा जारी रखें।') : phrase(errors.payment, 'भुगतान की पुष्टि तक इस खरीदार का नोटिस रुका है।')))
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
  if (!rows.length || el('story').value.trim() !== parsedStory) return
  const asOf = el('asOf').value
  const columns = eligible() ? fields : [...fields, ['contractDue', 'Contract due date', 'date']]
  el('review').hidden = false
  el('reviewHead').replaceChildren(...columns.map(([, title]) => node('th', title)))
  el('reviewBody').replaceChildren()
  const incompleteBuyers = new Set()
  const owners = el('receiptOwners')
  owners.replaceChildren()
  for (const receipt of new Set(rows.flatMap(row => row.unassigned || []))) {
    const group = node('fieldset')
    group.append(node('legend', phrase('Which delivery was this payment for?', 'यह भुगतान किस डिलीवरी के लिए था?')))
    group.append(node('p', receipt.payment.text))
    for (const index of receipt.candidates) {
      const row = rows[index]
      const caption = [index + 1, row.buyer, row.delivery, row.amount && money(row.amount)].filter(Boolean).join(' · ')
      group.append(control(caption, () => { assignReceipt(rows, receipt, index); active = index; renderReview() }))
    }
    owners.append(group)
  }
  const hasReceipts = rows.some(row => row.payment || row.unassigned?.length)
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
  if (answers.includes(null)) problems.push(phrase('Answer all three eligibility questions.', 'पात्रता के तीनों सवालों का जवाब दें।'))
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
  const selected = el('recipient').value
  el('recipient').replaceChildren(...recipients.map(name => node('option', name)))
  if (recipients.includes(selected)) el('recipient').value = selected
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
function rowSummary() {
  const row = rows[active]
  const hindi = el('language').value === 'hi-IN'
  const lang = el('language').value
  const p = row.payment
  return [
    row.buyer || phrase('Unnamed buyer', 'खरीदार का नाम दर्ज नहीं है'),
    row.amount ? money(row.amount) : phrase('Bill amount missing', 'बिल की रकम दर्ज नहीं है'),
    row.delivery ? displayDate(row.delivery, lang) : phrase('Delivery date missing', 'डिलीवरी की तारीख दर्ज नहीं है'),
    row.termsKnown ? (row.writtenDays ? row.writtenDays + phrase(' written days', ' दिन लिखित') : phrase('No written terms', 'कोई लिखित शर्त नहीं थी')) : phrase('Written terms unconfirmed', 'लिखित शर्तों की पुष्टि बाकी है'),
    row.resolved && phrase('Objection resolved ', 'आपत्ति दूर हुई ') + displayDate(row.resolved, lang),
    !eligible() && row.contractDue && displayDate(row.contractDue, lang),
    p && (p.amount ? money(p.amount) + phrase(' received', ' मिले') : phrase('Payment mentioned', 'भुगतान का ज़िक्र है')),
    p?.assignment === 'confirmed' && p.amount > 0 && p.amount <= row.amount && phrase('Principal after payment ', 'भुगतान के बाद बकाया मूलधन ') + money(row.amount - p.amount),
    p?.assignment === 'confirmed' && p.date && displayDate(p.date, lang),
    (p || row.unassigned?.length) && Object.keys(questions(row, el('asOf').value, eligible())).length && phrase('Buyer on hold', 'इस खरीदार का नोटिस रुका है')
  ].filter(Boolean).join(hindi ? '। ' : '. ')
}
function readRow() {
  cancelInput()
  const lang = el('language').value
  const summary = rowSummary()
  voiceTarget = 'rowVoiceStatus'
  el(voiceTarget).textContent = summary
  voice.speak(summary, lang)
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
let readbackSession = null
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
      phase(phrase('Use your Flow shortcut, then choose Use answer', 'Flow का शॉर्टकट दबाकर बोलें, फिर जवाब दर्ज करें।'))
      return await desktopReply(signal)
    }
    phase(phrase('Opening microphone for Wispr', 'माइक्रोफ़ोन चालू हो रहा है।'))
    const text = await dictateWithWispr({token, language, signal, short: mode !== 'story',
      ready(finish) {
        finishRecording = finish
        showListening(mode)
        phase(mode === 'story' ? 'Recording for Wispr. Choose Finish recording when done.' : phrase('Listening for Wispr', 'सुन रहा है।'))
      },
      processing() {
        finishRecording = null
        showListening('')
        if (mode === 'story') el('dictate').textContent = 'Cancel transcription'
        if (mode === 'command') el('command').textContent = 'Cancel transcription'
        phase(phrase('Transcribing with Wispr', 'आपका जवाब लिखा जा रहा है।'))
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

function reviewAudio(mode) {
  return {speakAndWait: voice.speakAndWait, prepareAnswer: provider() === 'desktop' ? desktopReply : null,
    listenOnce: provider() === 'browser' ? voice.listenOnce : (lang, signal) => externalReply(mode, lang, signal)}
}

function stopGuidedReview() {
  if (readbackSession) {
    readbackSession.abort()
    readbackSession = null
    cancelInput()
  }
  if (!reviewSession) return
  reviewSession.abort()
  cancelInput()
  reviewSession = null
  el('guidedReview').textContent = 'Review by voice'
  el('guidedReview').setAttribute('aria-pressed', 'false')
  el('guidedStatus').textContent = 'Voice review stopped.'
}
el('guidedReview').onclick = () => reviewSession ? stopGuidedReview() : startGuidedReview()
async function startGuidedReview() {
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
      audio: reviewAudio('review'), issuesFor: row => questions(row, el('asOf').value, eligible()),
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
    message = phrase('Voice review paused. ', 'बोलकर समीक्षा रुक गई है। ') + error.message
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
function setReviewLanguage() {
  el('flowReply').lang = el('language').value
  el('flowReply').querySelector('label').textContent = phrase('Hold your Flow shortcut (Fn by default), speak, release, then press Enter.', 'Flow का शॉर्टकट (आमतौर पर Fn) दबाकर बोलें, छोड़ें, फिर Enter दबाएँ।')
  el('flowReply').querySelector('button').textContent = phrase('Use answer', 'जवाब दर्ज करें')
}
el('language').onchange = () => {
  stopAll()
  el('guidedStatus').textContent = ''
  setReviewLanguage()
  renderReview()
}
setReviewLanguage()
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
    storyChanged()
  })
}
el('read').onclick = async () => {
  cancelInput()
  const session = new AbortController()
  readbackSession = session
  voiceTarget = 'rowVoiceStatus'
  const target = rows[active]
  const lang = el('language').value
  const prompt = rowSummary() + phrase('. Is that correct? Choose Sahi or Galat.', '। सही है? सही या गलत चुनें।')
  el(voiceTarget).textContent = prompt
  try {
    if (el('command').disabled) {
      await voice.speakAndWait(prompt, lang, session.signal)
      return
    }
    const answer = await askWithAudio(reviewAudio('command'), prompt, lang, session.signal, undefined, () => {
      el(voiceTarget).textContent = phrase('Listening for Sahi or Galat.', 'सही या गलत बोलें।')
    })
    session.signal.throwIfAborted()
    if (rows[active] !== target) return
    const text = answer.trim().toLowerCase().replace(/[.!?।]+$/u, '')
    if (/^(?:yes|haan|हाँ|हां|sahi|सही|correct)$/u.test(text)) rowAction('accept')
    else if (/^(?:no|nahi|नहीं|galat|गलत|wrong)$/u.test(text)) rowAction('edit')
    else el(voiceTarget).textContent = phrase('Choose Sahi or Galat for this delivery.', 'इस डिलीवरी के लिए सही या गलत चुनें।')
  } catch (error) {
    if (!session.signal.aborted) el(voiceTarget).textContent = error.message
  } finally {
    if (readbackSession === session) { readbackSession = null; session.abort() }
  }
}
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
