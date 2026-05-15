import { extractHostname, clamp, scoreToSeverity } from '../lib/utils'

const SERPER_API_KEY = import.meta.env.VITE_SERPER_API_KEY

const STOPWORDS = new Set([
  'para', 'como', 'este', 'esta', 'estos', 'estas', 'desde', 'hasta', 'sobre', 'entre',
  'pero', 'porque', 'muy', 'más', 'menos', 'solo', 'sólo', 'tambien', 'también',
  'that', 'with', 'from', 'your', 'this', 'have', 'will', 'http', 'https', 'www', 'com'
])

const EXCLUDED_HOSTS = [
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'youtube.com',
  'x.com',
  'twitter.com',
  'wikipedia.org',
  'pinterest.com',
  'tiktok.com',
  'amazon.com',
  'mercadolibre.cl',
  'mercadolibre.com',
  'maps.google.com',
  'google.com'
]

function cleanText(text = '') {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenize(text = '') {
  return cleanText(text)
    .split(' ')
    .filter(w => w.length >= 4 && !STOPWORDS.has(w))
}

function topTerms(text, limit = 10) {
  const freq = new Map()
  for (const word of tokenize(text)) {
    freq.set(word, (freq.get(word) || 0) + 1)
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word)
}

function unique(arr) {
  return [...new Set(arr.filter(Boolean))]
}

function isExcludedHost(host) {
  return EXCLUDED_HOSTS.some(bad => host === bad || host.endsWith(`.${bad}`))
}

async function fetchSiteText(url) {
  const res = await fetch('https://r.jina.ai/' + url, {
    headers: { Accept: 'text/plain' }
  })

  if (!res.ok) {
    throw new Error(`No se pudo leer el contenido del sitio (HTTP ${res.status})`)
  }

  return await res.text()
}

async function searchResultsForQuery(query) {
  if (!SERPER_API_KEY) {
    throw new Error('Falta VITE_SERPER_API_KEY en el .env')
  }

  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-KEY': SERPER_API_KEY
    },
    body: JSON.stringify({
      q: query,
      gl: 'cl',
      hl: 'es',
      num: 10
    })
  })

  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`SERPER HTTP ${res.status}: ${txt.slice(0, 160)}`)
  }

  const data = await res.json()

  return (data.organic || []).map(item => ({
    title: item.title || '',
    url: item.link || ''
  }))
}

function buildQueriesFromTerms(terms, hostname) {
  const domainHint = hostname.split('.').slice(0, -1).join(' ') || hostname.split('.')[0]

  const base = unique([
    terms.slice(0, 2).join(' '),
    terms.slice(2, 4).join(' '),
    terms.slice(0, 1).concat(terms.slice(4, 6)).join(' '),
    domainHint
  ]).filter(q => q && q.trim().length > 3)

  return base.slice(0, 4)
}

function rankCompetitors(allResults, ownHost) {
  const map = new Map()

  for (const { query, results } of allResults) {
    for (const [index, item] of results.entries()) {
      const host = extractHostname(item.url || item.link || '')

      if (!host || host === ownHost || isExcludedHost(host)) continue

      const prev = map.get(host) || {
        domain: host,
        hits: 0,
        bestPosition: 99,
        queries: new Set(),
        titles: []
      }

      prev.hits += 1
      prev.bestPosition = Math.min(prev.bestPosition, index + 1)
      prev.queries.add(query)
      if (item.title) prev.titles.push(item.title)

      map.set(host, prev)
    }
  }

  return [...map.values()]
    .map(item => ({
      ...item,
      queries: [...item.queries],
      score: clamp(item.hits * 18 + Math.max(0, 12 - item.bestPosition), 1, 100)
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
}

export async function runCompetitors(url) {
  const ownHost = extractHostname(url)

  try {
    const siteText = await fetchSiteText(url)
    const terms = topTerms(siteText, 8)
    const queries = buildQueriesFromTerms(terms, ownHost)

    const settled = await Promise.allSettled(
      queries.map(async query => ({
        query,
        results: await searchResultsForQuery(query)
      }))
    )

    const allResults = settled
      .filter(r => r.status === 'fulfilled')
      .map(r => r.value)

    const failed = settled
      .filter(r => r.status === 'rejected')
      .map(r => r.reason?.message || 'Query fallida')

    const competitors = rankCompetitors(allResults, ownHost)

    let score = 35
    if (competitors.length) {
      score = clamp(
        50 + competitors.reduce((acc, c) => acc + Math.min(c.hits, 3), 0) * 5,
        35,
        88
      )
    }

    return {
      analyzer: 'competitors',
      score,
      severity: scoreToSeverity(score),
      summary: competitors.length
        ? `Competidores detectados: ${competitors.length}`
        : 'Sin competidores detectados automáticamente',
      findings: competitors.length
        ? [
            `Dominio analizado: ${ownHost}`,
            `Queries generadas: ${queries.join(' | ')}`,
            ...competitors.map(c =>
              `${c.domain} · apariciones: ${c.hits} · mejor posición: ${c.bestPosition} · queries: ${c.queries.join(', ')}`
            ),
            ...(failed.length ? [`⚠ Queries fallidas: ${failed.length}.`] : [])
          ]
        : [
            `Dominio analizado: ${ownHost}`,
            `Queries generadas: ${queries.join(' | ')}`,
            'No hubo resultados suficientes para estimar competidores.',
            ...(failed.length ? failed.slice(0, 2).map(msg => `⚠ ${msg}`) : []),
            'Ajusta términos, país (gl) o idioma (hl) para mejorar precisión.'
          ]
    }
  } catch (e) {
    return {
      analyzer: 'competitors',
      score: 30,
      severity: 'high',
      summary: 'Error en análisis de competidores',
      findings: [
        `Dominio analizado: ${ownHost}`,
        e.message || 'No se pudo analizar el sitio'
      ]
    }
  }
}