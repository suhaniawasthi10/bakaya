// The browser receives only a short-lived Wispr client JWT.
export function isClientToken(value) {
  return /^[\w-]+\.[\w-]+\.[\w-]+$/u.test(value)
}

export function encodeWav(samples) {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const tag = (offset, value) => bytes.set(new TextEncoder().encode(value), offset)
  tag(0, 'RIFF')
  view.setUint32(4, bytes.length - 8, true)
  tag(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true)
  view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  tag(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true)
  }
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}

export async function transcribe(token, audio, language, signal) {
  if (!isClientToken(token)) throw new Error('Enter a short-lived Wispr client token.')
  const response = await fetch('https://platform-api.wisprflow.ai/api/v1/dash/client_api', {
    method: 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store',
    headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
    signal, body: JSON.stringify({audio, language: [language.split('-')[0]], context: {app: {name: 'Bakaya', type: 'other'}}})
  })
  if ([401, 403].includes(response.status)) throw new Error('Wispr refused this token. Enter a fresh client token or select Wispr Flow desktop.')
  if (response.status === 429) throw new Error('Wispr’s usage limit was reached. Try later or select desktop dictation.')
  if (!response.ok) throw new Error('Wispr transcription failed (HTTP ' + response.status + '). Try again or use desktop dictation.')
  const data = await response.json()
  if (typeof data.text !== 'string') throw new Error('Wispr returned no transcript.')
  return data.text.trim()
}

async function recordClip({signal, short, ready}) {
  const stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1}})
  let context, recorder, timer, meter, removeCancel
  let lastSpeech = 0
  try {
    signal.throwIfAborted()
    recorder = new MediaRecorder(stream)
    const chunks = []
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    // Use the level meter only for short answers. Stories end when the user clicks Finish.
    let analyser
    if (short) {
      context = new AudioContext()
      analyser = context.createAnalyser()
      context.createMediaStreamSource(stream).connect(analyser)
    }
    await new Promise((resolve, reject) => {
      const finish = () => { if (recorder.state === 'recording') recorder.stop() }
      const cancel = () => { finish(); reject(signal.reason) }
      recorder.onstop = resolve
      recorder.onerror = () => reject(new Error('Recording failed. Check the microphone and retry.'))
      signal.addEventListener('abort', cancel, {once: true})
      removeCancel = () => signal.removeEventListener('abort', cancel)
      recorder.start()
      ready(finish)
      timer = setTimeout(finish, short ? 8000 : 120000)
      if (short) {
        const samples = new Float32Array(analyser.fftSize)
        meter = setInterval(() => {
          analyser.getFloatTimeDomainData(samples)
          const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
          if (rms > 0.014) lastSpeech = performance.now()
          if (lastSpeech && performance.now() - lastSpeech > 1000) finish()
        }, 100)
      }
    })
    signal.throwIfAborted()
    if (short && !lastSpeech && context.state === 'running') return null
    return new Blob(chunks, {type: recorder.mimeType})
  } finally {
    removeCancel?.()
    clearTimeout(timer)
    clearInterval(meter)
    stream.getTracks().forEach(track => track.stop())
    if (context) await context.close()
  }
}

export async function dictateWithWispr({token, language, signal, short, ready, processing}) {
  if (!isClientToken(token)) throw new Error('Enter a short-lived Wispr client token.')
  const clip = await recordClip({signal, short, ready})
  signal.throwIfAborted()
  if (!clip) return ''
  processing()
  // Decoding at the target rate resamples the browser recording. Rendering downmixes to mono.
  const decoder = new OfflineAudioContext(1, 1, 16000)
  const decoded = await decoder.decodeAudioData(await clip.arrayBuffer())
  const renderer = new OfflineAudioContext(1, decoded.length, 16000)
  const source = renderer.createBufferSource()
  source.buffer = decoded
  source.connect(renderer.destination)
  source.start()
  const mono = (await renderer.startRendering()).getChannelData(0)
  signal.throwIfAborted()
  return transcribe(token, encodeWav(mono), language, AbortSignal.any([signal, AbortSignal.timeout(30000)]))
}
