import {utcDate} from './calc.js'

export const SAMPLE = 'Mere teen buyers ne paisa nahi diya. Sharma Garments ko 14 July ko 85 hazaar ka maal bheja tha, bole Diwali ke baad denge. Gupta Traders ko 3 September ko 1 lakh 20 hazaar ka, usme likha tha 30 din. Kapoor Exports ko 20 September ko 95 hazaar ka maal gaya, koi likha nahi, bole agle hafte denge.'
export const ENGLISH_SAMPLE = 'I have three unpaid buyers. I sent Sharma Garments goods worth 85,000 rupees on 14 July. They said they will pay after Diwali. I sent Gupta Traders goods worth 1 lakh 20 thousand on 3 September, and the written terms were 30 days. I sent Kapoor Exports goods worth 95,000 on 20 September, nothing in writing, they said next week.'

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
const noTerms = /(?:koi\s+likha\s+nahi[n]?|kuch\s+likha\s+nahi|zubani|कोई लिख[ाे] नहीं|लिखित (?:में )?नहीं|मौखिक|nothing in writing|no written terms|no written agreement)/iu
const written = /(?:\b(?:likha|likhit|written)\b|लिखा|लिखित)/iu
const duration = /(\d+)\s*(?:days?\b|din\b|दिन)/giu
const repeatDuration = /\b(?:instead|or)\s+\d+|या\s*\d+/iu
const introductions = /^(?:mere\s+\S+\s+buyers?\s+ne\s+paisa\s+nahi\s+diya|i have [\w-]+ unpaid buyers|मेरे\s+\S+\s+(?:खरीदारों|खरीदार|बायर्स) ने पैसे? नहीं दिए?)[.!]?$/iu

export function normalize(text) {
  return String(text ?? '').normalize('NFC').replace(/[०-९]/g, d => String(d.charCodeAt(0) - 2406)).trim()
}

export function parseDate(text) {
  const matches = [...normalize(text).matchAll(datePattern)]
  if (matches.length !== 1) return null
  const [, d1, m1, m2, d2, year, dn, mn, yn] = matches[0]
  const day = Number(d1 || d2 || dn)
  const monthNumber = Number(mn || months.get((m1 || m2).toLowerCase()))
  const source = normalize(text)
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
  const clean = normalize(text).replace(datePattern, ' ').replace(duration, ' ')
  if (/(?:\b(?:crores?|millions?|billions?|hundred|dollars?|usd|euros?)\b|करोड़|सौ|[$€£])/iu.test(clean)) return null
  const matches = [...clean.matchAll(moneyPattern)]
  if (matches.length !== 1) return null
  const [, first, lakhs, extra, thousands] = matches[0]
  const amount = numeric(first) * (lakhs ? 100000 : thousands ? 1000 : 1) + (extra ? numeric(extra) * 1000 : 0)
  return amount > 0 && Number.isSafeInteger(Math.round(amount * 100)) ? amount : null
}

function buyerPrefix(fragment) {
  const english = fragment.match(/^(?:(?:i|we)\s+)?sent\s+(.+?)\s+(?:goods|items|materials?)\b/iu)
  if (english) return {buyer: english[1].trim(), rest: fragment.slice(english[0].length)}
  const local = fragment.match(/^([^.,।!?\n]+?)\s+(?:ko|se|को|से)(?=\s|$)/iu)
  if (local && !/^\d/u.test(local[1]) && !/^(?:(?:they|bole|usme)\b|बोले|उसमें)/iu.test(local[1])) {
    return {buyer: local[1].trim(), rest: fragment.slice(local[0].length)}
  }
  return null
}

function fragments(story) {
  const out = []
  for (const sentence of story.split(/(?<!\d)\.|\.(?!\d)|[।!?\n]+/u)) {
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

function readEntry({buyer, rest}) {
  const promises = []
  const factsParts = []
  for (const clause of rest.split(/,(?!\d|\s*\d{4}\b)|[;。]|\s*\|\s*/u)) {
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
  return {buyer, amount: parseAmount(amountText), delivery: relative || otherDate ? null : parseDate(facts),
    writtenDays, termsKnown, resolved: '', relative, notes: notes.join(' · ')}
}

export function parseStory(text) {
  const entries = []
  for (const fragment of fragments(normalize(text))) {
    if (introductions.test(fragment)) continue
    const named = buyerPrefix(fragment)
    if (named) entries.push(named)
    else if (entries.length && (promisePattern.test(fragment.slice(0, 15)) || /^(?:written|nothing in writing|no written|usme|उसमें|लिखित|koi likha)/iu.test(fragment))) {
      entries.at(-1).rest += ' | ' + fragment
    } else entries.push({buyer: '', rest: fragment})
  }
  return entries.map(readEntry)
}

export function questions(row, asOf, eligible = true) {
  const errors = {}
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
