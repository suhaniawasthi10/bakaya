// Run locally with stdout piped to a clipboard utility. Only the expiring JWT leaves this process.
const key = process.env.WISPR_API_KEY
if (!key || process.stdout.isTTY) {
  console.error('Set WISPR_API_KEY locally and pipe this command to a clipboard utility. See README.')
  process.exit(1)
}
try {
  const response = await fetch('https://platform-api.wisprflow.ai/api/v1/dash/generate_access_token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'},
    body: JSON.stringify({client_id: 'bakaya-local-demo', duration_secs: 3600})
  })
  if (!response.ok) throw new Error('Wispr returned HTTP ' + response.status)
  const {access_token: token} = await response.json()
  if (typeof token !== 'string' || !/^[\w-]+\.[\w-]+\.[\w-]+$/u.test(token)) throw new Error('Missing client token')
  process.stdout.write(token)
} catch (error) {
  console.error('Could not generate a Wispr client token. ' + error.message)
  process.exitCode = 1
}
