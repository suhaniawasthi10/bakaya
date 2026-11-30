import test from 'node:test'
import assert from 'node:assert/strict'
import {isClientToken, encodeWav, transcribe} from '../public/wispr.js'

test('Wispr receives mono PCM16 WAV with a short-lived bearer credential', async t => {
  const token = 'test.client.token'
  const audio = encodeWav([-1, 0, 0.5, 1])
  const wav = Buffer.from(audio, 'base64')
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.readUInt32LE(4), wav.length - 8)
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt32LE(24), 16000)
  assert.equal(wav.readUInt16LE(34), 16)
  assert.deepEqual([44,46,48,50].map(i => wav.readInt16LE(i)), [-32768,0,16384,32767])
  const fetch = t.mock.method(globalThis, 'fetch', async (url, {headers, body}) => {
    assert.equal(url, 'https://platform-api.wisprflow.ai/api/v1/dash/client_api')
    assert.equal(headers.Authorization, 'Bearer ' + token)
    assert.deepEqual(JSON.parse(body), {audio, language: ['hi'], context: {app: {name: 'Bakaya', type: 'other'}}})
    return Response.json({text: ' हाँ '})
  })
  assert.equal(await transcribe(token, audio, 'hi-IN'), 'हाँ')
  assert.equal(isClientToken('fl-org-key'), false)
  await assert.rejects(transcribe('fl-org-key', audio, 'en-IN'), /client token/)
  assert.equal(fetch.mock.callCount(), 1)
  fetch.mock.mockImplementation(async () => new Response(null, {status: 401}))
  await assert.rejects(transcribe(token, audio, 'en-IN'), /fresh client token/)
})
