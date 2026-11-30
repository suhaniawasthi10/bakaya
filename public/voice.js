import {parseAmountAnswer, parseDate, normalize, saysNoWrittenTerms} from './parser.js'
import {hindiSpeech} from './hindi.js'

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
        const value = parseAmountAnswer(paidAmount[1])
        return value ? {action: 'paidAmount', value} : null
      }
      const paidDate = text.match(/^(?:payment date|paid on|received on|payment ki date|भुगतान की तारीख)\s+(.+)$/u)
      if (paidDate || (!payment.date && !/^(?:delivery|डिलीवरी|amount|रकम|rakam)\s/u.test(text))) {
        const value = parseDate(paidDate ? paidDate[1] : text)
        if (value) return {action: 'paidDate', value}
        if (paidDate) return null
      }
      if (!(payment.amount > 0)) {
        const value = parseAmountAnswer(text)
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
  if (saysNoWrittenTerms(text)) return {action: 'noTerms'}
  if (Object.hasOwn(commands, text)) return {action: commands[text]}
  const date = text.match(/^(?:delivery date|delivery|डिलीवरी|date|तारीख|तारीख़|डेट)\s+(.+)$/u)
  if (date && parseDate(date[1])) return {action: 'delivery', value: parseDate(date[1])}
  const amount = text.match(/^(?:rakam|रकम|रक़म|amount)\s+(.+)$/u)
  if (amount && parseAmountAnswer(amount[1])) return {action: 'amount', value: parseAmountAnswer(amount[1])}
  return null
}

// Browser APIs are touched only after the page wires up a user's controls.
export function createVoice(onStatus, onListening) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  let recognizer
  let utterance
  let voiceTimer
  const synth = window.speechSynthesis
  synth?.getVoices?.() // Chrome loads the list asynchronously on the first request.
  function stop() {
    if (recognizer) {
      const running = recognizer
      recognizer = null
      running.abort()
    }
    clearTimeout(voiceTimer)
    if (utterance || synth?.speaking || synth?.pending) {
      utterance = null
      synth?.cancel()
    }
    onListening('')
  }
  function speak(text, language, finished, failed = onStatus) {
    stop()
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      failed('Read-back is unavailable on this device. Review the row on screen.')
      return
    }
    const current = new window.SpeechSynthesisUtterance(language === 'hi-IN' ? hindiSpeech(text) : text)
    utterance = current
    current.lang = language
    current.onend = () => {
      if (utterance !== current) return
      utterance = null
      finished?.()
    }
    current.onerror = () => {
      if (utterance !== current) return
      utterance = null
      failed('Read-back stopped. Review the row on screen or restart voice review.')
    }
    function play(deadline) {
      if (utterance !== current) return
      const candidates = (synth.getVoices?.() || []).filter(v => v.lang.toLowerCase().split(/[-_]/u)[0] === language.split('-')[0])
      const exact = candidates.filter(v => v.lang.replace('_','-').toLowerCase() === language.toLowerCase())
      const voice = exact.find(v => v.localService) || exact[0] || candidates[0]
      if (voice) current.voice = voice
      else if (language === 'hi-IN') {
        if (Date.now() < deadline) {
          voiceTimer = setTimeout(() => play(deadline), 100)
          return
        }
        utterance = null
        failed('हिन्दी आवाज़ उपलब्ध नहीं है। Hindi playback needs a Hindi system voice. Enable one, reopen the browser and retry.')
        return
      }
      synth.speak(current)
    }
    play(Date.now() + 1500)
  }

  function listen(mode, language, onText, failed = onStatus, ready) {
    stop()
    if (!Recognition) { failed('Use Chrome, or type.'); return }
    const guided = mode === 'review'
    let answer = null
    try {
      const current = new Recognition()
      recognizer = current
      current.lang = language
      current.continuous = mode === 'story'
      current.interimResults = false
      current.onstart = () => {
        if (recognizer !== current) return
        if (!guided) onStatus(mode === 'story' ? 'Listening to your story…' : 'Listening for a row command…')
        onListening(mode)
        ready?.()
      }
      current.onresult = event => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (recognizer !== current || answer !== null) return
          if (!event.results[i].isFinal) continue
          const transcript = event.results[i][0].transcript.trim()
          if (guided) {
            answer = transcript
            // Deliver after onend, when the microphone is closed.
            current.stop()
          } else onText(transcript)
        }
      }
      current.onerror = event => {
        if (recognizer !== current) return
        // Wait for onend before repeating a silent turn, just as for a final reply.
        if (guided && event.error === 'no-speech') { answer = ''; return }
        recognizer = null
        onListening('')
        failed(event.error === 'not-allowed' ? 'Microphone access was denied. Edit the row or enable the microphone.'
          : 'Speech input was unavailable (' + event.error + '). Type or edit the row.')
      }
      current.onend = () => {
        if (recognizer !== current) return
        recognizer = null
        onListening('')
        if (guided) onText(answer ?? '')
        else onStatus(null)
      }
      current.start()
    } catch {
      recognizer = null
      onListening('')
      failed('Speech input could not start. Use Chrome, or type.')
    }
  }

  // Settle once, including when a device never fires its expected terminal event.
  function audioTurn(signal, timeout, start, onTimeout) {
    signal.throwIfAborted()
    return new Promise((resolve, reject) => {
      let settled = false
      function finish(callback, value) {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal.removeEventListener('abort', cancel)
        callback(value)
      }
      const done = value => finish(resolve, value)
      const fail = reason => finish(reject, new Error(reason))
      function cancel() {
        stop()
        finish(reject, signal.reason)
      }
      const timer = setTimeout(() => { stop(); onTimeout(done, fail) }, timeout)
      signal.addEventListener('abort', cancel, {once: true})
      try { start(done, fail) } catch (error) { stop(); fail(error.message) }
    })
  }
  async function speakAndWait(text, language, signal) {
    // Short utterances also keep long edited notices working in Chrome.
    const spoken = language === 'hi-IN' ? hindiSpeech(text) : text
    const chunks = spoken.match(/.{1,145}(?:\s+|$)|\S+/gu) || []
    for (const chunk of chunks) {
      await audioTurn(signal, 30000, (done, fail) => speak(chunk.trim(), language, done, fail),
        (_, fail) => fail('Read-back timed out. Review the row on screen or restart voice review.'))
    }
  }
  function listenOnce(language, signal, ready) {
    return audioTurn(signal, 15000, (done, fail) => listen('review', language, done, fail, ready), done => done(''))
  }
  return {available: Boolean(Recognition), guidedAvailable: Boolean(Recognition && window.speechSynthesis && window.SpeechSynthesisUtterance),
    speak, listen, stop, speakAndWait, listenOnce}
}
