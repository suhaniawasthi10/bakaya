import {hindiQuantityDigits} from './hindi.js'
import {utcDate, paymentQuestions} from './calc.js'

export const SAMPLE = 'Mere teen buyers ne paisa nahi diya. Sharma Garments ko 14 July ko 85 hazaar ka maal bheja tha, bole Diwali ke baad denge. Gupta Traders ko 3 September ko 1 lakh 20 hazaar ka, usme likha tha 30 din. Kapoor Exports ko 20 September ko 95 hazaar ka maal gaya, koi likha nahi, bole agle hafte denge.'
export const ENGLISH_SAMPLE = 'I have three unpaid buyers. I sent Sharma Garments goods worth 85,000 rupees on 14 July. They said they will pay after Diwali. I sent Gupta Traders goods worth 1 lakh 20 thousand on 3 September, and the written terms were 30 days. I sent Kapoor Exports goods worth 95,000 on 20 September, nothing in writing, they said next week.'

export const HINDI_FLOW_SAMPLE = `- Sharma Garments को 14 जुलाई को ₹85,000 का माल भेजा। शर्त लिखित नहीं थी।
- ₹20,000 मिल गए Gupta Traders को।
- 3 सितंबर को ₹35,000 का माल भेजा। शर्त लिखित नहीं थी।`

const monthNames = [
  'january jan janvari janwari जनवरी', 'february feb farvari farwari फ़रवरी फरवरी',
  'march mar मार्च', 'april apr aprail अप्रैल', 'may mai मई', 'june jun जून',
  'july jul julai जुलाई', 'august aug agast अगस्त', 'september sept sep sitambar सितंबर सितम्बर',
  'october oct aktubar अक्टूबर अक्तूबर', 'november nov navambar नवंबर नवम्बर',
  'december dec disambar दिसंबर दिसम्बर'
]
const months = new Map(monthNames.flatMap((names, index) => names.split(' ').map(n => [n, index + 1])))
const month = [...months.keys()].sort((a, b) => b.length - a.length).join('|')
const namedDay = '(\\d{1,2})(?:st|nd|rd|th)?'
const left = '(?<![\\p{L}\\p{M}\\d])'
const right = '(?![\\p{L}\\p{M}\\d])'
const datePattern = new RegExp(left + '(?:' + namedDay + '\\s+(' + month + ')|(' + month + ')\\s+' + namedDay + ')(?:,?\\s+(\\d{4}))?' + right
  + '|' + left + '(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{2,4}))?' + right, 'giu')
const relativePattern = /(?<![\p{L}\p{M}])(?:kal|parso[n]?|pichhle hafte|pichle hafte|कल|परसों?|पिछले हफ्ते|yesterday|tomorrow|last week)(?![\p{L}\p{M}])/iu
const promisePattern = /(?:\b(?:bole|bola|they said|they promised|promised|will pay|diwali ke baad|agle hafte)\b|बोले|कहा|दिवाली के बाद|अगले हफ्ते)/iu
const noTerms = /(?:koi\s+likha\s+nahi[n]?|kuch\s+likha\s+nahi[n]?|zubani|(?:(?:कोई|कुछ)\s+)?लिखित\s+शर्त(?:ें)?\s+नहीं|(?:koi\s+)?likhit\s+shart(?:ein)?\s+nahi[n]?|(?:कोई|कुछ) लिख[ाे] नहीं|(?:शर्त(?:ें)?\s+)?लिखित (?:में )?नहीं|(?:भुगतान की शर्तें\s+|शर्तें\s+)?मौखिक|nothing in writing|no written terms|no written agreement)/iu
const noTermsReply = new RegExp('^(?:' + noTerms.source + ')(?:\\s+(?:था|थी|थीं|थे|है|हैं|tha|thi|the))?$', 'iu')
export function saysNoWrittenTerms(text) {
  return noTermsReply.test(normalize(text).replace(/[.!?।]+$/u, '').trim())
}
// A dictated pause can put a delivery's terms in a sentence of their own.
const termsFollowup = /^(?:भुगतान की शर्तें|शर्तें|मौखिक शर्त|कोई लिखित शर्त|कुछ लिखा नहीं|koi likhit shart|bhugtan ki shart|(?:the )?written|nothing in writing|no written|usme|उसमें|लिखित|koi likha)/iu
const written = /(?:\b(?:likha|likhit|written)\b|लिखा|लिखित)/iu
const duration = /(\d+)\s*(?:days?\b|din\b|दिन)/giu
const repeatDuration = /\b(?:instead|or)\s+\d+|या\s*\d+/iu
const introductions = /^(?:mere\s+\S+\s+buyers?\s+ne\s+paisa\s+nahi\s+diya|i have [\w-]+ unpaid buyers|मेरे\s+\S+\s+(?:खरीदारों|खरीदार|बायर्स) ने पैसे? नहीं दिए?)[.!]?$/iu

export function normalize(text) {
  return String(text ?? '').normalize('NFC').replace(/[०-९]/g, d => String(d.charCodeAt(0) - 2406)).trim()
}

export function parseDate(text) {
  const source = hindiQuantityDigits(normalize(text))
  const matches = [...source.matchAll(datePattern)]
  if (matches.length !== 1) return null
  const [, d1, m1, m2, d2, year, dn, mn, yn] = matches[0]
  const day = Number(d1 || d2 || dn)
  const monthNumber = Number(mn || months.get((m1 || m2).toLowerCase()))
  const head = source.slice(0, matches[0].index)
  const tail = source.slice(matches[0].index + matches[0][0].length)
  if (/[/-]$/u.test(head) || /^[/-]/u.test(tail)) return null
  if (/^,\s*\d{2,3}\b/u.test(tail) && !year && !yn) return null
  const value = [yn || year || '2026', String(monthNumber).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
  try { utcDate(value); return value } catch { return null }
}

const number = '(?:\\d[\\d,]*(?:\\.\\d+)?)'
const thousand = '(?:hazaar|hazar|hajaar|hajar|thousand|हज़ार|हजार|k)'
const lakh = '(?:lakhs?|lacs?|लाख)'
const moneyPattern = new RegExp('(?<![\\p{L}\\p{M}\\d.,/₹-])(?:₹\\s*)?(' + number + ')\\s*(?:(' + lakh + ')(?:\\s+(' + number + ')\\s*' + thousand + ')?|(' + thousand + '))?' + right, 'giu')

function numeric(str) {
  if (str.includes(',') && !/^\d{1,3}(?:(?:,\d{3})+|(?:,\d{2})*,\d{3})(?:\.\d+)?$/.test(str)) return NaN
  return Number(str.replaceAll(',', ''))
}

export function parseAmount(text) {
  const clean = hindiQuantityDigits(normalize(text)).replace(datePattern, ' ').replace(duration, ' ')
    .replace(/(?:one|ek|एक)(?=\s+(?:lakhs?|लाख))/giu, '1')
    .replace(/(?:bees|बीस|twenty)(?=\s+(?:hazaar|hazar|हज़ार|हजार|thousand))/giu, '20')
    .replace(/(?:bayalis|बयालीस|forty[- ]two)(?=\s+(?:hazaar|hazar|हज़ार|हजार|thousand))/giu, '42')
  if (/(?:\b(?:crores?|millions?|billions?|hundred|dollars?|usd|euros?)\b|करोड़|सौ|[$€£])/iu.test(clean)) return null
  const matches = [...clean.matchAll(moneyPattern)]
  if (matches.length !== 1) return null
  const unmatched = clean.slice(0, matches[0].index) + clean.slice(matches[0].index + matches[0][0].length)
  if (new RegExp(left + '(?:' + lakh + '|' + thousand + ')' + right, 'iu').test(unmatched)) return null
  const [, first, lakhs, extra, thousands] = matches[0]
  const amount = numeric(first) * (lakhs ? 100000 : thousands ? 1000 : 1) + (extra ? numeric(extra) * 1000 : 0)
  return amount > 0 && Number.isSafeInteger(Math.round(amount * 100)) ? amount : null
}

// A short spoken correction must consist entirely of one amount.
export function parseAmountAnswer(reply) {
  const tens = ['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety']
  const units = ['one','two','three','four','five','six','seven','eight','nine']
  const digits = hindiQuantityDigits(normalize(reply).toLowerCase())
    .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](one|two|three|four|five|six|seven|eight|nine))?\b/gu,
      (_, ten, unit) => (tens.indexOf(ten) + 2) * 10 + units.indexOf(unit) + 1)
    .replace(/^(?:₹|rs\.?|rupees)\s*/u, '').replace(/\s*(?:rupees|रुपये|रुपए)$/u, '')
  const candidate = digits.replace(/^(?:one|ek|एक)(?=\s)/u, '1').replace(/^(?:bees|बीस)(?=\s)/u, '20')
  if (!new RegExp('^' + number + '(?:\\s*(?:' + lakh + '(?:\\s+' + number + '\\s*' + thousand + ')?|' + thousand + '))?$', 'iu').test(candidate)) return null
  return parseAmount(candidate)
}

const receiptPattern = /(?:\b(?:paid|received|transferred|part[- ]payment|partial payment|mil(?:e|a|i|\s+gay[aei])|aa?ye(?:\s+the)?|de\s+diy[ae]|jama\s+kiy[ae])\b|मिल गए|मिल गये|मिले|मिला|आए थे|आये थे|दे दिए|दे दिये|भुगतान किया)/iu
const unpaidPattern = /\b(?:not|never|hasn.t|haven.t)\s+(?:yet\s+)?(?:paid|received)|\b(?:to|will|would|be)\s+(?:be\s+)?paid|\bunpaid\b|नहीं मिले|nahi[n]? mile/giu

function mentionsReceipt(text) {
  return receiptPattern.test(text.replace(unpaidPattern, ' '))
}

function buyerPrefix(fragment) {
  const indirect = fragment.match(/^(?:(?:i|we)\s+)?(?:sent|delivered)\s+(?:goods|items|materials?)(.*?)\s+to\s+(.+?)(?=\s+(?:on|worth|for)\s|[,.]|$)/iu)
  if (indirect) return {buyer: indirect[2].trim(), rest: indirect[1] + ' ' + fragment.slice(indirect[0].length)}
  const invoice = fragment.match(/^(.+?)\s+(?:ka bill|का बिल)\s+/iu)
  if (invoice) return {buyer: invoice[1].trim(), rest: fragment.slice(invoice[0].length)}
  const english = fragment.match(/^(?:(?:i|we)\s+)?sent\s+(.+?)\s+(?:goods|items|materials?)\b/iu)
  if (english) return {buyer: english[1].trim(), rest: fragment.slice(english[0].length)}
  const local = fragment.match(/^([^.,।!?\n]+?)\s+(?:ko|se|को|से)(?=\s|$)/iu)
  if (local && !/^\d/u.test(local[1]) && !/^(?:(?:they|bole|usme)\b|बोले|उसमें)/iu.test(local[1])) {
    return {buyer: local[1].trim().replace(/^(?:maine|मैंने|हमने)\s+/iu, ''), rest: fragment.slice(local[0].length)}
  }
  return null
}

function fragments(story) {
  const out = []
  // Dictation often writes “Rs. 85,000”. That period belongs to the currency.
  const sentences = story.replace(/^[ \t]*(?:[-*•]|\d{1,2}[.)])[ \t]+/gmu, '').replace(/\bRs\.[ \t]*(?=\d)/giu, '₹')
  for (const sentence of sentences.split(/(?<!\d)\.|\.(?!\d)|[।!?\n]+/u)) {
    const words = sentence.trim().split(/(\s+(?:aur|और|and)\s+)/iu)
    let current = words[0]
    for (let i = 1; i < words.length; i += 2) {
      const next = words[i + 1]
      if (buyerPrefix(next)) {
        out.push(current)
        current = next
      } else current += words[i] + next
    }
    if (current.trim()) out.push(current.trim())
  }
  return out
}

// Dictation sometimes removes the pause that separates an invoice from its receipt.
function splitReceipt(clause) {
  if (!mentionsReceipt(clause)) return [clause]
  const marker = clause.search(receiptPattern)
  const before = clause.slice(0, marker)
  const dateSpans = [...before.matchAll(datePattern)]
  const amounts = [...before.matchAll(moneyPattern)].filter(match => {
    return !dateSpans.some(date => match.index >= date.index && match.index < date.index + date[0].length)
  })
  if (!amounts.length) return [clause]
  // “85 hazaar ka maal gaya 20 hazaar mil gaye” or “goods worth 85000 they paid 20000”.
  const last = amounts.at(-1)
  const spokenTail = before.match(/(?:bees|बीस|twenty|bayalis|बयालीस)\s+(?:hazaar|hazar|हजार|हज़ार|thousand)\s*$/iu)
  const cut = spokenTail?.index ?? (amounts.length > 1 ? last.index : marker)
  const invoicePart = before.slice(0, cut)
  if (!/(?:\b(?:maal|tha|bheja|goods|worth|bill|invoice|delivered|sent)\b|माल|बिल|था|भेजा)/iu.test(invoicePart)) return [clause]
  return [clause.slice(0, cut), clause.slice(cut)]
}

function readEntry({buyer, rest}, collectReceipt) {
  rest = hindiQuantityDigits(rest)
  const promises = []
  const receipts = []
  const factsParts = []
  const clauses = rest.split(/,(?!\d|\s+\d{4}\b(?!\s*(?:mil|मिल)))|[;。|]|\s+(?:and|aur|और)\s+/iu)
  for (const clause of clauses.flatMap(splitReceipt)) {
    if (mentionsReceipt(clause)) {
      receipts.push(clause.trim())
      continue
    }
    const index = clause.search(promisePattern)
    let facts = clause
    if (index >= 0) {
      promises.push(clause.slice(index).trim())
      facts = clause.slice(0, index)
    }
    factsParts.push(facts)
  }
  const facts = factsParts.join(' ')
  const relative = facts.match(relativePattern)?.[0] ?? ''
  const otherDate = /(?:invoice\s+(?:date|dated)|invoiced|payment\s+(?:due|date)|due\s+(?:on|date)|objection\s+(?:on|resolved)|बिल की तारीख)/iu.test(facts)
  const terms = [...facts.matchAll(duration)]
  const explicitNone = noTerms.test(facts)
  const hasWritten = written.test(facts) && terms.length === 1 && !repeatDuration.test(facts)
  const writtenDays = !explicitNone && hasWritten ? Number(terms[0][1]) : null
  const termsKnown = explicitNone ? terms.length === 0 : hasWritten
  const notes = [...promises]
  if (writtenDays > 45) notes.push('Written term ' + writtenDays + ' days. Statutory limit 45 days.')
  // Mask even invalid dates so a broken date cannot become a plausible amount.
  const amountText = facts.replace(/\d+[/-]\d+(?:[/-]\d+)?/g, ' ').replace(datePattern, ' ')
  receipts.forEach(collectReceipt)
  return {buyer, amount: parseAmount(amountText), delivery: relative || otherDate ? null : parseDate(facts),
    writtenDays, termsKnown, resolved: '', relative, notes: notes.join(' · ')}
}

function explicitPayer(text) {
  const subject = text.match(/^(.+?)\s+(?:(?:has|had)\s+)?(?:paid|transferred)\b/iu)?.[1]
    ?? text.match(/\bfrom\s+(.+?)(?=\s+on\s+|$)/iu)?.[1]
    ?? text.match(/^(.+?)\s+(?:ने|से|ne|se)\s+/iu)?.[1]
  if (!subject || /^(?:they|they said.*|he|she|the buyer|उन्होंने|उनसे|unhone)$/iu.test(subject)) return ''
  return subject.trim()
}
const buyerId = name => normalize(name).toLowerCase().replace(/\s+/gu, ' ')

function attachReceipt(row, payment) {
  if (row.payment) {
    row.payment.multiple = true
    row.payment.text = [row.payment.text, payment.text].filter(Boolean).join(' · ')
  } else row.payment = payment
}

export function assignReceipt(rows, receipt, index) {
  if (!rows[index]?.unassigned?.includes(receipt)) return false
  attachReceipt(rows[index], receipt.payment)
  for (const row of rows) {
    if (row.unassigned) row.unassigned = row.unassigned.filter(item => item !== receipt)
  }
  return true
}

export function parseStory(text) {
  const entries = []
  const receipts = []
  const deliveryWords = /(?:\b(?:goods|materials?|items|bill|maal|bheja|gaya)\b|माल|का बिल)/iu
  const parts = fragments(normalize(text))
  for (let i = 0; i < parts.length; i++) {
    const fragment = parts[i]
    if (introductions.test(fragment)) continue
    if (!deliveryWords.test(fragment) && mentionsReceipt(fragment)) {
      // Flow can place a delivery addressee at the end of the receipt line.
      // Join only with a following date-led delivery. The payer still needs confirmation.
      const marker = fragment.match(receiptPattern)
      const tail = fragment.slice(marker.index + marker[0].length).trim()
      const heading = tail.match(/^([\p{L}\p{M}][\p{L}\p{M} &'’-]*?)\s+(?:को|ko)$/iu)
      const next = parts[i + 1] || ''
      const date = [...hindiQuantityDigits(next).matchAll(datePattern)][0]
      if (heading && date?.index === 0 && deliveryWords.test(next) && !explicitPayer(fragment)) {
        receipts.push({text: fragment, context: entries.length - 1, nextInvoice: entries.length})
        entries.push({buyer: heading[1].trim(), rest: next})
        i++
      } else receipts.push({text: fragment, context: entries.length - 1, standalone: true})
      continue
    }
    const named = buyerPrefix(fragment)
    if (named) entries.push(named)
    else if (entries.length && (promisePattern.test(fragment.slice(0, 15)) || saysNoWrittenTerms(fragment) || termsFollowup.test(fragment))) {
      entries.at(-1).rest += ' | ' + fragment
    } else entries.push({buyer: '', rest: fragment})
  }
  // Keep an isolated receipt visible even when no delivery was dictated.
  if (!entries.length && receipts.length) entries.push({buyer: '', rest: ''})
  const rows = entries.map((entry, context) => readEntry(entry, text => receipts.push({text, context})))
  for (const receipt of receipts) {
    const raw = receipt.text
    const text = hindiQuantityDigits(raw)
    const payment = {amount: parseAmount(text), date: relativePattern.test(text) ? '' : parseDate(text) || '',
      assignment: 'pending', multiple: [...text.replace(datePattern, ' ').matchAll(moneyPattern)].length > 1, text: raw}
    const payer = explicitPayer(raw)
    const indices = rows.map((_, i) => i)
    let candidates
    if (receipt.nextInvoice != null) candidates = indices.filter(i => i <= receipt.nextInvoice)
    else if (payer) candidates = indices.filter(i => buyerId(rows[i].buyer) === buyerId(payer))
    else if (receipt.standalone) candidates = indices.filter(i => i <= receipt.context)
    else candidates = [receipt.context]
    if (candidates.length === 1) attachReceipt(rows[candidates[0]], payment)
    else {
      if (!candidates.length) candidates = indices
      const item = {payment, candidates}
      for (const i of candidates) (rows[i].unassigned ??= []).push(item)
    }
  }
  return rows
}

export function questions(row, asOf, eligible = true) {
  const errors = paymentQuestions(row)
  const name = row.buyer.trim() || 'this buyer'
  if (!row.buyer.trim()) errors.buyer = 'What is the buyer’s name?'
  if (!(row.amount > 0)) errors.amount = 'How much does ' + name + ' owe?'
  else if (!row.confirmAmount && (row.amount < 1000 || row.amount > 1000000)) errors.amount = 'Confirm this unusual amount.'
  if (!row.delivery) errors.delivery = row.relative ? 'What delivery date did “' + row.relative + '” mean?' : 'When were the goods delivered to ' + name + '?'
  else if (asOf && !row.confirmDate) {
    const cutoff = utcDate(asOf)
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 2)
    if (row.delivery > asOf || row.delivery < cutoff.toISOString().slice(0, 10)) errors.delivery = 'Confirm this delivery date.'
  }
  if (eligible && !row.termsKnown) errors.writtenDays = 'Were any credit days agreed in writing?'
  if (row.writtenDays != null && (!Number.isInteger(row.writtenDays) || row.writtenDays < 1)) errors.writtenDays = 'Enter positive whole days.'
  if (row.resolved && row.resolved < row.delivery) errors.resolved = 'Resolution must be on or after delivery.'
  if (!eligible && !row.contractDue) errors.contractDue = 'What due date did you agree with this buyer?'
  return errors
}
