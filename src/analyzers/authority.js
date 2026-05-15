import { clamp, scoreToSeverity, extractHostname } from '../lib/utils'

const OPR_API_KEY = import.meta.env.VITE_OPENPAGERANK_API_KEY

function countMatches(text, regex) {
  return (text.match(regex) || []).length
}

function getTitle(html) {
  return html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, '').trim() || ''
}

function getMetaDescription(html) {
  return (
    html.match(/name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/content=["']([^"']+)["'][^>]+name=["']description["']/i)?.[1] ||
    ''
  )
}

async function fetchOpenPageRank(host) {
  if (!OPR_API_KEY) {
    throw new Error('Falta VITE_OPENPAGERANK_API_KEY en el .env')
  }

  const endpoint = `/opr/api/v1.0/getPageRank?domains%5B0%5D=${encodeURIComponent(host)}`

  const r = await fetch(endpoint, {
    method: 'GET',
    headers: {
      'API-OPR': OPR_API_KEY,
      'Accept': 'application/json'
    }
  })

  if (!r.ok) {
    const txt = await r.text()
    throw new Error(`Open PageRank HTTP ${r.status}: ${txt.slice(0, 160)}`)
  }

  return await r.json()
}

export async function runAuthority(url) {
  const host = extractHostname(url)
  let score = 28
  let findings = [`Dominio: ${host}`]

  try {
    const [htmlRes, textRes] = await Promise.all([
      fetch('https://r.jina.ai/' + url, { headers: { Accept: 'text/html' } }),
      fetch('https://r.jina.ai/' + url, { headers: { Accept: 'text/plain' } }),
    ])

    const html = await htmlRes.text()
    const text = await textRes.text()

    let oprScore = null

    try {
      const d = await fetchOpenPageRank(host)
      const e = d?.response?.[0]

      if (e && e.page_rank_decimal != null) {
        oprScore = parseFloat(e.page_rank_decimal)
        const mapped = Math.round(oprScore * 10)
        score += Math.min(45, mapped)
        findings.push(`✓ Open PageRank: ${oprScore}/10`)
        if (e.rank) findings.push(`✓ Rank global Open PageRank: ${e.rank}`)
      } else {
        findings.push('⚠ Open PageRank sin datos para este dominio.')
      }
    } catch (err) {
      findings.push(`⚠ Open PageRank no disponible: ${err.message || 'error desconocido'}`)
    }

    const title = getTitle(html)
    const meta = getMetaDescription(html)

    if (title && meta) {
      score += 6
      findings.push('✓ Señales básicas de marca presentes (title + meta description).')
    }

    const brandMentions = host
      ? countMatches(text.toLowerCase(), new RegExp(host.replace(/\./g, '\\.'), 'gi'))
      : 0

    if (brandMentions >= 3) {
      score += 6
      findings.push(`✓ Menciones de marca/dominio en contenido: ${brandMentions}.`)
    } else if (brandMentions > 0) {
      score += 2
      findings.push(`⚠ Pocas menciones de marca/dominio: ${brandMentions}.`)
    }

    const outboundLinks = [...html.matchAll(/<a[^>]+href=["']([^"']+)["']/gi)]
      .map(m => m[1])
      .filter(href => /^https?:\/\//i.test(href) && !href.includes(host))

    if (outboundLinks.length >= 3) {
      score += 4
      findings.push(`✓ Enlaces salientes detectados: ${outboundLinks.length}.`)
    } else {
      findings.push('⚠ Pocos enlaces salientes; baja señal de citación/referencia.')
    }

    const schema = /application\/ld\+json/i.test(html)
    if (schema) {
      score += 4
      findings.push('✓ Schema.org presente.')
    }

    const socialProfiles = countMatches(
      html,
      /(twitter\.com|x\.com|linkedin\.com|facebook\.com|instagram\.com|youtube\.com)/gi
    )
    if (socialProfiles >= 1) {
      score += 4
      findings.push(`✓ Perfiles sociales/enlaces de entidad detectados: ${socialProfiles}.`)
    }

    const internalLinks = [...html.matchAll(/<a[^>]+href=["']([^"']+)["']/gi)]
      .map(m => m[1])
      .filter(href => href.startsWith('/') || href.includes(host))

    if (internalLinks.length >= 10) {
      score += 5
      findings.push(`✓ Enlazado interno visible: ${internalLinks.length} enlaces.`)
    } else if (internalLinks.length > 0) {
      score += 2
      findings.push(`⚠ Enlazado interno limitado: ${internalLinks.length}.`)
    }

    if (oprScore == null) {
      findings.push('⚠ Score basado en proxies on-page; para autoridad real añade backlinks/referring domains.')
    }
  } catch (e) {
    score = 25
    findings = [
      `Dominio: ${host}`,
      '✗ Error en análisis de autoridad.',
      e.message?.slice(0, 80) || 'No se pudo analizar.'
    ]
  }

  const s = clamp(score, 0, 100)

  return {
    analyzer: 'authority',
    score: s,
    severity: scoreToSeverity(s),
    summary: `Autoridad: ${s}/100`,
    findings
  }
}