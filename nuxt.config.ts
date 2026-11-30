// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  modules: [
    '@nuxtjs/sitemap',
    '@nuxt/eslint',
    '@nuxt/image',
    '@nuxtjs/google-fonts'
  ],

  // `nuxt generate --envName workers` (bun run generate:workers): a fully static
  // build in .output/public for the Cloudflare Worker (SNA-3473). The Docker
  // image's `nuxt build` never sees this block, so it stays a node-server build
  // with server/ handling every request.
  // /b5parking is not linked from the site, so the crawler would not find it;
  // it is listed here. Its crawler guard and the HTML no-cache rule from server/
  // are reproduced in workers/site.js, because a static build has no server.
  // @nuxt/image switches to its static provider on generate and prerenders the
  // sizes the pages use under /_ipx.
  $env: {
    workers: {
      nitro: {
        preset: 'static',
        // Cloudflare compresses at the edge; .br/.gz sidecars would only be
        // served as extra files.
        compressPublicAssets: false,
        prerender: {
          crawlLinks: true,
          routes: ['/', '/cv', '/b5parking'],
          failOnError: true
        }
      }
    }
  },

  devtools: { enabled: true },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Kirsty Wright — paramedic with the London Ambulance Service and creator of SnapMedic, a clinical toolkit for UK ambulance clinicians.' },
        { name: 'theme-color', content: '#fafaf7' },
        { property: 'og:locale', content: 'en_GB' },
        { property: 'og:site_name', content: 'Kirsty Wright' },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary' }
      ],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' }
      ]
    }
  },

  css: ['~/assets/main.css'],

  site: {
    url: 'https://kirsty.dev',
    name: 'Kirsty Wright'
  },

  future: { compatibilityVersion: 4 },

  compatibilityDate: '2026-05-01',

  nitro: {
    preset: 'node-server',
    compressPublicAssets: { brotli: true, gzip: true }
  },

  vite: {
    plugins: [tailwindcss()],
    build: { target: 'es2020' }
  },

  eslint: {
    config: {
      stylistic: { quotes: 'single', commaDangle: 'never' }
    }
  },

  googleFonts: {
    families: {
      'Fraunces': [500],
      'Inter': [400, 600],
      'JetBrains Mono': [400]
    },
    display: 'swap',
    prefetch: true,
    preconnect: true,
    preload: true
  },

  image: {
    quality: 80,
    format: ['webp', 'avif'],
    screens: { sm: 640, md: 768, lg: 1024, xl: 1280 }
  },

  sitemap: {
    exclude: ['/b5parking', '/b5parking/**']
  }
})
