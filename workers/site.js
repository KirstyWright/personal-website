/**
 * The kirsty-dev Worker (SNA-3473). The site itself is static assets from
 * `nuxt generate --envName workers`; this script runs first for every path
 * (see wrangler.jsonc) and reproduces the two things server/ does in the
 * Docker build:
 *
 * - server/middleware/b5parking-guard.ts: every response under /b5parking
 *   (any case) gets X-Robots-Tag, and known AI crawlers get a 403.
 * - server/plugins/cache-headers.ts: HTML is never cached, so a browser cannot
 *   hold a page that points at /_nuxt/ bundles a later deploy removed. This
 *   also covers the 404 page served for a missing /_nuxt/ chunk, which would
 *   otherwise carry the one-year immutable rule from _headers.
 *
 * Keep AI_AGENTS in step with server/middleware/b5parking-guard.ts and
 * public/robots.txt.
 */

const AI_AGENTS = [
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'ClaudeBot',
  'Claude-Web',
  'Claude-User',
  'Claude-SearchBot',
  'anthropic-ai',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'GoogleOther',
  'Google-CloudVertexBot',
  'Gemini-Deep-Research',
  'Applebot-Extended',
  'Amazonbot',
  'Meta-ExternalAgent',
  'Meta-ExternalFetcher',
  'FacebookBot',
  'CCBot',
  'Bytespider',
  'TikTokSpider',
  'cohere-ai',
  'cohere-training-data-crawler',
  'MistralAI-User',
  'DuckAssistBot',
  'YouBot',
  'Diffbot',
  'ImagesiftBot',
  'Omgilibot',
  'Omgili',
  'Timpibot',
  'PanguBot',
  'Kangaroo Bot',
  'AI2Bot',
  'Ai2Bot-Dolma',
  'Scrapy',
  'img2dataset',
  'webzio',
  'Webzio-Extended'
]
const AI_PATTERN = new RegExp(AI_AGENTS.map(a => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i')

const ROBOTS_TAG = 'noindex, nofollow, noarchive, nosnippet, noimageai, noai'

// The `/*` rule of workers/public/_headers. Cloudflare does not apply _headers to a
// response the Worker builds itself (the 403 below). Keep the two in step.
const SECURITY_HEADERS = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'strict-origin-when-cross-origin'
}

/**
 * The /b5parking path a request means, decoded and lower-cased, or null.
 * The Nuxt server matched the route case-insensitively; static assets do not.
 * @param {string} pathname
 */
function b5ParkingPath(pathname) {
  let path = pathname
  try {
    path = decodeURIComponent(pathname)
  }
  catch {
    // Malformed escapes: match on the raw path.
  }
  path = path.toLowerCase()
  return path === '/b5parking' || path.startsWith('/b5parking/') ? path : null
}

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch: (request: Request) => Promise<Response> } }} env
   */
  async fetch(request, env) {
    const url = new URL(request.url)
    const b5Path = b5ParkingPath(url.pathname)
    const b5 = b5Path !== null

    if (b5 && AI_PATTERN.test(request.headers.get('user-agent') ?? '')) {
      return new Response('Not for AI crawlers.\n', {
        status: 403,
        headers: {
          ...SECURITY_HEADERS,
          'x-robots-tag': ROBOTS_TAG,
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store'
        }
      })
    }

    // /B5Parking and friends: send people to the one URL that exists as a file.
    if (b5 && b5Path !== url.pathname) {
      url.pathname = b5Path
      return new Response(null, {
        status: 308,
        headers: {
          ...SECURITY_HEADERS,
          'x-robots-tag': ROBOTS_TAG,
          'location': url.pathname + url.search,
          'cache-control': 'no-store'
        }
      })
    }

    const asset = await env.ASSETS.fetch(request)
    const isHtml = (asset.headers.get('content-type') ?? '').toLowerCase().startsWith('text/html')
    if (!b5 && !isHtml) return asset

    const response = new Response(asset.body, asset)
    if (b5) response.headers.set('x-robots-tag', ROBOTS_TAG)
    if (isHtml) response.headers.set('cache-control', 'no-cache, no-store, must-revalidate')
    return response
  }
}
