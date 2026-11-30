import {assignReceipt, normalize, parseAmountAnswer, parseDate, saysNoWrittenTerms} from './parser.js'
import {hindiQuantityDigits} from './hindi.js'
import {parseCommand} from './voice.js'
import {displayDate, money} from './notice.js'

function decision(text) {
  const answer = normalize(text).toLowerCase().replace(/[.!?।,]+$/u, '').trim()
  if (/^(?:yes|yes please|yes,? this bill|this bill|haan(?: ji)?|han|हाँ(?: जी)?|हां(?: जी)?|जी हाँ|इसी बिल का)$/u.test(answer)) return 'yes'
  if (/^(?:no|no thanks|no thank you|skip|unsure|not sure|i don.t know|another bill|nahi[n]?|pata nahi[n]?|नहीं|नही|पता नहीं|दूसरा बिल)$/u.test(answer)) return 'skip'
  return null
}

// Speech services may return calendar days as words even when the typed
// parser normally sees digits. Convert only within a single date answer.
const dayWords = [
  'एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस',
  'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twenty-one twenty-two twenty-three twenty-four twenty-five twenty-six twenty-seven twenty-eight twenty-nine thirty thirty-one',
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth twenty-first twenty-second twenty-third twenty-fourth twenty-fifth twenty-sixth twenty-seventh twenty-eighth twenty-ninth thirtieth thirty-first'
]
const dayNumbers = new Map(dayWords.flatMap(list => list.split(' ').map((word, i) => [word, i + 1])))
const spokenDay = new RegExp('(?<![\\p{L}\\p{M}])(' + [...dayNumbers.keys()]
  .sort((a, b) => b.length - a.length).join('|').replaceAll('-', '[- ]') + ')(?![\\p{L}\\p{M}])', 'giu')

function spokenDate(text) {
  return normalize(text).toLowerCase().replace(spokenDay, word => dayNumbers.get(word.replace(' ', '-')))
    .replace(/(\d)(?:st|nd|rd|th)?\s+of\s+/iu, '$1 ')
}

function receiptDate(text, payment) {
  if (decision(text) === 'skip') return 'skip'
  if (/(?:\b(?:not|maybe|or|nahi[n]?)\b|नहीं|शायद|(?:^|\s)या(?:\s|$))/iu.test(text)) return null
  const command = parseCommand(spokenDate(text), payment)
  return command?.action === 'paidDate' ? command.value : null
}

function invoiceAnswer(field, transcript) {
  const text = normalize(transcript).toLowerCase().replace(/[.!?।]+$/u, '').trim()
  if (field === 'delivery') {
    const date = spokenDate(text).replace(/^on\s+/u, '')
    if (!/^(?:\d{1,2}(?:st|nd|rd|th)?\s+[\p{L}\p{M}]+|[\p{L}\p{M}]+\s+\d{1,2}(?:st|nd|rd|th)?)(?:,?\s+\d{4})?$|^\d{1,2}[/-]\d{1,2}(?:[/-]\d{4})?$/u.test(date)) return null
    const delivery = parseDate(date)
    return delivery ? {delivery, relative: ''} : null
  }
  if (field === 'writtenDays') {
    if (/^(?:no|none|नहीं)$/u.test(text) || saysNoWrittenTerms(text)) return {writtenDays: null, termsKnown: true}
    const days = /^(\d{1,3})(?:\s*(?:days?|din|दिन))?$/u.exec(spokenDate(hindiQuantityDigits(text)))
    return days && Number(days[1]) > 0 ? {writtenDays: Number(days[1]), termsKnown: true} : null
  }
  const amount = parseAmountAnswer(text)
  return amount ? {amount} : null
}

// A desktop dictation field can be ready during playback. Microphones wait for silence.
export async function askWithAudio(audio, prompt, language, signal, onSpoken, onListening) {
  if (audio.prepareAnswer) {
    const reply = audio.prepareAnswer(signal)
    const playback = audio.speakAndWait(prompt, language, signal).then(onSpoken)
    const [answer] = await Promise.all([reply, playback])
    return answer
  }
  await audio.speakAndWait(prompt, language, signal)
  signal.throwIfAborted()
  onSpoken?.()
  return audio.listenOnce(language, signal, onListening)
}

// Each answer belongs to one awaited question. Recheck cancellation before using it.
export async function runReview({rows, startIndex, language, issuesFor, select, refresh, draftFor, audio, status, signal}) {
  const phrase = (en, hi) => language === 'hi-IN' ? hi : en
  async function say(text) {
    signal.throwIfAborted()
    status(phrase('Speaking', 'बोल रहा है'), text)
    await audio.speakAndWait(text, language, signal)
    signal.throwIfAborted()
  }
  async function ask(text, interpret) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const again = phrase('Please try again. ', 'कृपया फिर से बोलें। ')
      const prompt = (attempt ? again : '') + text
      signal.throwIfAborted()
      status(phrase('Speaking', 'बोल रहा है'), prompt)
      const ready = audio.prepareAnswer ? phrase('Answer with Flow', 'Flow से जवाब दें') : phrase('Opening microphone', 'माइक्रोफ़ोन चालू हो रहा है')
      const heard = await askWithAudio(audio, prompt, language, signal,
        () => status(ready, text), () => status(phrase('Listening', 'सुन रहा है'), text))
      signal.throwIfAborted()
      const answer = interpret(heard)
      if (answer != null) return answer
    }
    throw new Error(phrase('Edit the highlighted delivery or restart voice review.',
      'समीक्षा रुकी है। चुनी हुई पंक्ति सुधारें या बोलकर समीक्षा फिर शुरू करें।'))
  }
  const unassigned = new Set(rows.flatMap(row => row.unassigned || []))
  for (const receipt of unassigned) {
    const paid = receipt.payment.amount ? money(receipt.payment.amount) : phrase('the payment', 'यह भुगतान')
    const choices = receipt.candidates.map(i => {
      const row = rows[i]
      const sameAmount = receipt.candidates.some(other => other !== i && rows[other].amount === row.amount)
      const label = row.amount && !sameAmount ? money(row.amount) :
        [row.buyer, row.delivery && displayDate(row.delivery, language), row.amount && money(row.amount)].filter(Boolean).join(' ')
      return phrase('For ' + (label || 'delivery') + ', say ' + (i + 1) + '.',
        (label || 'इस डिलीवरी') + ' वाले बिल के लिए ' + (i + 1) + ' कहें।')
    })
    const prompt = phrase('Which bill was ' + paid + ' for? ', paid + ' किस बिल के लिए मिले? ') +
      choices.join(' ') + phrase(' Or say unsure.', ' या कहें पता नहीं।')
    const index = await ask(prompt, text => {
      if (decision(text) === 'skip') return 'skip'
      const name = normalize(text).toLowerCase().replace(/[.!?।]+$/u, '').trim()
      const named = receipt.candidates.filter(i => rows[i].buyer && rows[i].buyer.toLowerCase() === name)
      if (named.length === 1) return named[0]
      const number = spokenDate(text).replace(/[.!?।]+$/u, '').trim()
      const i = Number(number) - 1
      return /^\d+$/u.test(number) && receipt.candidates.includes(i) ? i : null
    })
    if (index === 'skip') {
      await say(phrase('These bills are on hold until the payment is identified.', 'भुगतान की पहचान होने तक ये बिल रुके रहेंगे।'))
    } else if (assignReceipt(rows, receipt, index)) {
      if (!rows[index].payment.multiple) rows[index].payment.assignment = 'confirmed'
      refresh()
    }
  }
  const held = new Set()
  const offered = new Set()
  for (let index = startIndex; index < rows.length; index++) {
    signal.throwIfAborted()
    const row = rows[index]
    const buyer = row.buyer
    const key = buyer.trim().toLocaleLowerCase('en-IN').replace(/\s+/gu, ' ')
    if (held.has(key) || row.unassigned?.length) continue
    select(index)
    let issues = issuesFor(row)
    if (!row.rejected && !row.payment?.multiple && buyer.trim()) {
      const prompts = {
        amount: [!row.amount, 'How much was the original bill for ' + buyer + '?', buyer + ' के मूल बिल की रकम कितनी थी?'],
        delivery: [!row.delivery, 'When were the goods delivered to ' + buyer + '?', buyer + ' को माल किस तारीख को दिया था?'],
        writtenDays: [!row.termsKnown, 'For ' + buyer + ', say the number of written credit days or say “no written terms”.',
          buyer + ' के लिए लिखित भुगतान के दिन बताएं, या कहें “कुछ लिखा नहीं”।']
      }
      for (const [field, [missing, english, hindi]] of Object.entries(prompts)) {
        if (!missing || !issues[field]) continue
        const answer = await ask(phrase(english, hindi), text => invoiceAnswer(field, text))
        Object.assign(row, answer)
        refresh()
        issues = issuesFor(row)
        if (issues[field]) break // Unusual amounts and dates still require explicit confirmation.
      }
    }
    const manual = Object.keys(issues).find(field => !['payment', 'paidDate'].includes(field))
    if (row.rejected || row.payment?.multiple || manual) {
      const hindiFields = {buyer: 'खरीदार का नाम', amount: 'बिल की रकम', delivery: 'डिलीवरी की तारीख',
        writtenDays: 'लिखित भुगतान शर्तें', resolved: 'आपत्ति की तारीख', contractDue: 'तय भुगतान तारीख', paidAmount: 'मिली हुई रकम'}
      const reason = row.rejected ? phrase('Check the rejected delivery.', 'चुनी हुई डिलीवरी जाँचें।')
        : row.payment?.multiple ? phrase(issues.payment, 'कई भुगतान हैं। पहले उनका मिलान करें।')
        : phrase(issues[manual], (hindiFields[manual] || manual) + ' जाँचें।')
      await say([buyer, reason].filter(Boolean).join('. '))
      throw new Error(reason + ' ' + phrase('Check the highlighted row on screen, then select Review by voice again.',
        'स्क्रीन पर चुनी हुई पंक्ति जाँचें और फिर बोलकर समीक्षा शुरू करें।'))
    }

    const payment = row.payment
    if (payment && payment.assignment !== 'confirmed') {
      const paid = payment.amount ? money(payment.amount) : phrase('the payment', 'भुगतान')
      const answer = await ask(phrase(buyer + '’s bill was ' + money(row.amount) + '. Was ' + paid + ' received for this bill? Say yes or unsure.',
        buyer + ' का बिल ' + money(row.amount) + ' था। क्या ' + paid + ' इसी बिल के लिए मिले? हाँ या पता नहीं कहें।'), decision)
      payment.assignment = answer === 'yes' ? 'confirmed' : 'unsure'
      refresh()
      if (answer === 'skip') {
        held.add(key)
        await say(phrase(buyer + '’s notice is on hold.', buyer + ' का नोटिस रोक दिया है।'))
        continue
      }
    }
    if (payment && issuesFor(row).paidAmount) {
      const reason = phrase(issuesFor(row).paidAmount, 'इस बिल के लिए मिली हुई रकम जाँचें।')
      await say(reason)
      throw new Error(reason)
    }
    if (payment && !payment.date) {
      const balance = money(row.amount - payment.amount)
      const date = await ask(phrase(buyer + ' has ' + balance + ' principal outstanding after payment. When did the payment arrive?',
        'अब ' + buyer + ' से ' + balance + ' बकाया है। भुगतान किस तारीख को मिला?'), text => receiptDate(text, payment))
      if (date === 'skip') {
        held.add(key)
        await say(phrase(buyer + '’s notice is on hold until the receipt date is known.',
          'भुगतान की तारीख मिलने तक ' + buyer + ' का नोटिस रोक दिया है।'))
        continue
      }
      payment.date = date
      refresh()
    }
    const draft = draftFor(buyer)
    if (draft == null || offered.has(key)) continue
    offered.add(key)
    const receipt = payment ? phrase('Payment received on ' + displayDate(payment.date) + '. ',
      'भुगतान की तारीख ' + displayDate(payment.date, language) + '। ') : ''
    const read = await ask(receipt + phrase(buyer + '’s draft is ready. Shall I read it aloud?',
      buyer + ' का संदेश तैयार है। पढ़कर सुनाऊँ?'), decision)
    if (read === 'yes') await say(draft)
  }
  return phrase('Voice review complete.', 'बोलकर समीक्षा पूरी हुई।')
}
