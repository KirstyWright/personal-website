/**
 * Post-deploy smoke check for the kirsty-dev Worker (SNA-3473).
 * Usage: node scripts/smoke-workers.mjs <base-url>
 * The base URL is the workers.dev URL `wrangler deploy` printed, or a local
 * `wrangler dev` URL. The whole sequence is retried for about two minutes: a new
 * workers.dev host can 404 briefly and an edge can still serve the old version.
 */
import assert from 'node:assert/strict'

const base = process.argv[2]?.replace(/\/+$/, '')
assert.ok(base, 'usage: node scripts/smoke-workers.mjs <base-url>')

const BROWSER = 'Mozilla/5.0 (smoke-workers)'
const ROBOTS = 'noindex, nofollow, noarchive, nosnippet, noimageai, noai'
const HTML_CACHE = 'no-cache, no-store, must-revalidate'

async function get(path, userAgent = BROWSER) {
  const response = await fetch(`${base}${path}`, {
    redirect: 'manual',
    headers: { 'user-agent': userAgent }
  })
  return { response, body: await response.text() }
}

const header = (response, name) => response.headers.get(name)

function securityHeaders(response, path) {
  assert.match(header(response, 'strict-transport-security') ?? '', /max-age=31536000/, `${path} HSTS`)
  assert.equal(header(response, 'x-content-type-options'), 'nosniff', `${path} nosniff`)
  assert.equal(header(response, 'x-frame-options'), 'SAMEORIGIN', `${path} X-Frame-Options`)
}

async function checks() {
  let shell
  {
    const { response, body } = await get('/')
    shell = body
    assert.equal(response.status, 200, '/ status')
    assert.match(body, /<title>[^<]*Kirsty Wright[^<]*<\/title>/, '/ is the home page')
    assert.equal(header(response, 'cache-control'), HTML_CACHE, '/ Cache-Control')
    assert.equal(header(response, 'x-robots-tag'), null, '/ must stay indexable')
    securityHeaders(response, '/')
    console.log('/: 200, security headers, no-cache HTML')
  }

  {
    const { response, body } = await get('/health')
    assert.equal(response.status, 200, '/health status')
    assert.equal(body.trim(), 'ok', '/health body')
    assert.match(header(response, 'content-type') ?? '', /^text\/plain/, '/health content-type')
    securityHeaders(response, '/health')
    console.log('/health: 200 ok text/plain')
  }

  {
    const { response } = await get('/cv')
    assert.equal(response.status, 200, '/cv status')
    assert.equal(header(response, 'cache-control'), HTML_CACHE, '/cv Cache-Control')
    console.log('/cv: 200')
  }

  {
    const { response } = await get('/b5parking')
    assert.equal(response.status, 200, '/b5parking status')
    assert.equal(header(response, 'x-robots-tag'), ROBOTS, '/b5parking X-Robots-Tag')
    assert.equal(header(response, 'cache-control'), HTML_CACHE, '/b5parking Cache-Control')
    console.log('/b5parking: 200, X-Robots-Tag')
  }

  {
    const { response } = await get('/B5Parking?x=1')
    assert.equal(response.status, 308, '/B5Parking status')
    assert.equal(header(response, 'location'), '/b5parking?x=1', '/B5Parking Location')
    assert.equal(header(response, 'x-robots-tag'), ROBOTS, '/B5Parking X-Robots-Tag')
    console.log('/B5Parking?x=1: 308 to /b5parking?x=1, X-Robots-Tag')
  }

  for (const path of ['/b5parking', '/B5PARKING', '/b5parking/_payload.json']) {
    const { response } = await get(path, 'Mozilla/5.0 (compatible; GPTBot/1.2)')
    assert.equal(response.status, 403, `${path}: an AI crawler must get 403`)
    assert.equal(header(response, 'x-robots-tag'), ROBOTS, `${path} 403 X-Robots-Tag`)
    securityHeaders(response, `${path} (403)`)
    console.log(`${path} as GPTBot: 403`)
  }

  {
    const hashed = /(?:src|href)="(\/_nuxt\/[^"]+\.js)"/.exec(shell)?.[1]
    assert.ok(hashed, 'no /_nuxt/*.js referenced from the home page')
    const { response } = await get(hashed)
    assert.equal(response.status, 200, `${hashed} status`)
    assert.equal(
      header(response, 'cache-control'),
      'public, max-age=31536000, immutable',
      `${hashed} Cache-Control`
    )
    console.log(`${hashed}: 200, immutable`)
  }

  {
    const { response, body } = await get('/_nuxt/builds/latest.json')
    assert.equal(response.status, 200, '/_nuxt/builds/latest.json status')
    assert.equal(header(response, 'cache-control'), 'no-cache', 'latest.json must revalidate')
    const { id } = JSON.parse(body)
    const meta = await get(`/_nuxt/builds/meta/${id}.json`)
    assert.equal(meta.response.status, 200, 'build meta status')
    assert.ok(!/b5parking/i.test(meta.body), 'the build manifest must not list /b5parking')
    console.log('/_nuxt/builds/latest.json: no-cache; build manifest does not list /b5parking')
  }

  for (const path of ['/_nuxt/definitely-missing-0000.js', '/definitely-missing-0000']) {
    const { response } = await get(path)
    assert.equal(response.status, 404, `${path} status`)
    assert.equal(header(response, 'cache-control'), HTML_CACHE, `${path}: a 404 must not be cached`)
    console.log(`${path}: 404, not cached`)
  }
}

const deadline = Date.now() + 120_000
for (let attempt = 1; ; attempt++) {
  try {
    await checks()
    break
  }
  catch (error) {
    if (Date.now() > deadline) {
      console.error(`smoke check still failing after ${attempt} attempts; last failure:`)
      throw error
    }
    console.log(`attempt ${attempt} failed (${error.message}); retrying in 5s`)
    await new Promise(resolve => setTimeout(resolve, 5000))
  }
}
