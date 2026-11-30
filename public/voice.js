import {parseAmount, parseDate, normalize} from './parser.js'

export function parseCommand(transcript, payment) {
  const text = normalize(transcript).toLowerCase().replace(/[.!?।]+$/u, '').trim()
  if (payment && !payment.multiple) {
    if (/^(?:yes(?:,? this bill)?|this bill|haan|han|हाँ|हां|इसी बिल का)$/u.test(text)) {
      return {action: 'assignPayment', value: 'confirmed'}
    }
    if (/^(?:unsure|not sure|i don.t know|another bill|no|nahi[n]?|pata nahi[n]?|नहीं|पता नहीं|दूसरा बिल)$/u.test(text)) {
      return {action: 'assignPayment', value: 'unsure'}
    }
    if (payment.assignment === 'confirmed') {
      const paidAmount = text.match(/^(?:paid amount|payment amount|received(?! on\b)|मिली रकम|भुगतान राशि)\s+(.+)$/u)
      if (paidAmount) {
        const value = parseAmount(paidAmount[1])
        return value ? {action: 'paidAmount', value} : null
      }
      const paidDate = text.match(/^(?:payment date|paid on|received on|payment ki date|भुगतान की तारीख)\s+(.+)$/u)
      if (paidDate || (!payment.date && !/^(?:delivery|डिलीवरी|amount|रकम|rakam)\s/u.test(text))) {
        const value = parseDate(paidDate ? paidDate[1] : text)
        if (value) return {action: 'paidDate', value}
        if (paidDate) return null
      }
      if (!(payment.amount > 0)) {
        const value = parseAmount(text)
        if (value) return {action: 'paidAmount', value}
      }
    }
  }
  const commands = {
    sahi: 'accept', 'सही': 'accept', correct: 'accept',
    galat: 'edit', 'गलत': 'edit', wrong: 'edit',
    agla: 'next', 'अगला': 'next', next: 'next',
    'no written terms': 'noTerms', 'koi likha nahi': 'noTerms', 'कुछ लिखा नहीं': 'noTerms'
  }
  if (Object.hasOwn(commands, text)) return {action: commands[text]}
  const date = text.match(/^(?:delivery date|delivery|डिलीवरी|date|तारीख|तारीख़|डेट)\s+(.+)$/u)
  if (date && parseDate(date[1])) return {action: 'delivery', value: parseDate(date[1])}
  const amount = text.match(/^(?:rakam|रकम|रक़म|amount)\s+(.+)$/u)
  if (amount && parseAmount(amount[1])) return {action: 'amount', value: parseAmount(amount[1])}
  return null
}

// Browser APIs are touched only after the page wires up a user's controls.
export function createVoice(onStatus, onListening) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  let recognizer
  let utterance
  function stop() {
    if (recognizer) {
      const running = recognizer
      recognizer = null
      running.abort()
    }
    window.speechSynthesis?.cancel()
    onListening('')
  }
  function speak(text, language) {
    stop()
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      onStatus('Read-back is unavailable on this device. Review the highlighted row on screen.')
      return
    }
    utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = language
    utterance.onerror = e => {
      if (!['interrupted', 'canceled'].includes(e.error)) onStatus('Read-back was unavailable. Review the row on screen.')
    }
    window.speechSynthesis.speak(utterance)
  }
  function listen(mode, language, onText) {
    stop()
    if (!Recognition) { onStatus('Use Chrome, or type.'); return }
    try {
      const current = new Recognition()
      recognizer = current
      current.lang = language
      current.continuous = mode === 'story'
      current.interimResults = false
      current.onstart = () => {
        if (recognizer === current) {
          onStatus(mode === 'story' ? 'Listening to your story…' : 'Listening for a row command…')
          onListening(mode)
        }
      }
      current.onresult = event => {
        if (recognizer !== current) return
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) onText(event.results[i][0].transcript.trim())
        }
      }
      current.onerror = event => {
        if (recognizer !== current || event.error === 'aborted') return
        onStatus(event.error === 'not-allowed' ? 'Microphone access was denied. Type or use a sample story.'
          : 'Speech input was unavailable (' + event.error + '). Type or edit the row.')
      }
      current.onend = () => {
        if (recognizer === current) {
          recognizer = null
          onListening('')
          onStatus(null)
        }
      }
      current.start()
    } catch {
      recognizer = null
      onListening('')
      onStatus('Speech input could not start. Use Chrome, or type.')
    }
  }
  return {available: Boolean(Recognition), speak, listen, stop}
}
