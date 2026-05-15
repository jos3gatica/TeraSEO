import { clamp, scoreToSeverity } from '../lib/utils'

function normalizeForCompare(u = '') {
  try {
    const x = new URL(u)
    x.hash = ''
    if (x.pathname.endsWith('/') && x.pathname !== '/') {
      x.pathname = x.pathname.slice(0, -1)
    }
    return x.toString()
  } catch {
    return u
  }
}

function getMetaContent(html, name) {
  const re1 = new RegExp(`<meta[^>]+name=["']${name}["'][^>]+content=["']([^"']+)["']`, 'i')
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${name}["']`, 'i')
  return html.match(re1)?.[1] || html.match(re2)?.[1] || ''
}

async function safeFetchHtml(url) {
  try {
    const res = await fetch('https://r.jina.ai/' + url, {
      headers: { Accept: 'text/html' }
    })
    if (!res.ok) throw new Error(`Proxy HTML HTTP ${res.status}`)
    return await res.text()
  } catch (e) {
    throw new Error(e.message || 'No se pudo leer HTML')
  }
}

async function safeFetchLive(url) {
  try {
    const stripped = url.replace(/^https?:\/\//, '')
    const res = await fetch(`/proxy-live/${stripped}`, {
      method: 'GET',
      redirect: 'follow'
    })
    return {
      ok: true,
      status: res.status,
      finalUrl: res.url || url,
      xRobots: res.headers.get('x-robots-tag') || ''
    }
  } catch {
    return { ok: false, status: null, finalUrl: url, xRobots: '' }
  }
}

export async function runIndexation(url) {
  let score = 78
  let findings = []

  try {
    const [html, live] = await Promise.all([
      safeFetchHtml(url),
      safeFetchLive(url),
    ])

    const robotsMeta = getMetaContent(html, 'robots')
    const googlebotMeta = getMetaContent(html, 'googlebot')
    const hasNoindexMeta = /noindex/i.test(robotsMeta) || /noindex/i.test(googlebotMeta)
    const hasNoindexHeader = /noindex/i.test(live.xRobots) || /\bnone\b/i.test(live.xRobots)

    if (live.ok && live.status != null) {
      if (live.status >= 200 && live.status < 300) {
        findings.push(`✓ Estado HTTP final: ${live.status}.`)
      } else if (live.status >= 300 && live.status < 400) {
        score -= 15
        findings.push(`⚠ URL termina en redirección: ${live.status}.`)
      } else {
        score -= 25
        findings.push(`✗ Estado HTTP problemático: ${live.status}.`)
      }
    } else {
      findings.push('⚠ No se pudo verificar estado HTTP real (proxy-live no configurado o bloqueado).')
    }

    if (hasNoindexMeta) {
      score -= 50
      findings.push('✗ CRÍTICO: meta robots/googlebot con noindex.')
    } else {
      findings.push('✓ Sin noindex en meta robots/googlebot.')
    }

    if (live.ok) {
      if (hasNoindexHeader) {
        score -= 50
        findings.push(`✗ CRÍTICO: X-Robots-Tag bloquea indexación (${live.xRobots}).`)
      } else if (live.xRobots) {
        findings.push(`✓ X-Robots-Tag presente sin noindex: ${live.xRobots}.`)
      } else {
        findings.push('✓ Sin X-Robots-Tag restrictivo.')
      }
    } else {
      findings.push('⚠ No se pudo leer X-Robots-Tag (requiere proxy-live en vite.config.js).')
    }

    const can = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)
    if (can) {
      const canonical = can[1]
      findings.push(`✓ Canonical: ${canonical.slice(0, 80)}`)
      const same = normalizeForCompare(canonical) === normalizeForCompare(live.finalUrl || url)
      if (same) {
        findings.push('✓ Canonical autorreferente.')
      } else {
        score -= 6
        findings.push('⚠ Canonical apunta a otra URL distinta a la actual.')
      }
      if (!canonical.startsWith('http://') && !canonical.startsWith('https://')) {
        score -= 4
        findings.push('⚠ Canonical relativo; mejor usar URL absoluta.')
      }
    } else {
      score -= 8
      findings.push('⚠ Sin canonical — posible duplicidad o señal débil.')
    }

    const hreflangs = [...html.matchAll(/<link[^>]+rel=["']alternate["'][^>]+hreflang=["']([^"']+)["'][^>]*>/gi)]
    if (hreflangs.length) {
      findings.push(`✓ Hreflang detectado: ${hreflangs.length} variante(s).`)
      if (hreflangs.some(m => /x-default/i.test(m[1]))) {
        findings.push('✓ Hreflang x-default presente.')
      }
    }

    if (/application\/ld\+json/i.test(html)) {
      score += 4
      findings.push('✓ Schema.org presente.')
    } else {
      findings.push('⚠ Sin Schema.org visible.')
    }

    if (/name=["']robots["']/i.test(html) && /nofollow/i.test(robotsMeta)) {
      score -= 5
      findings.push('⚠ Meta robots incluye nofollow.')
    }

    if (/name=["']googlebot["']/i.test(html) && googlebotMeta) {
      findings.push(`✓ Meta googlebot detectado: ${googlebotMeta}.`)
    }

  } catch (e) {
    score = 45
    findings = [
      '⚠ No se pudo verificar indexación.',
      e.message?.slice(0, 80) || 'Fallo leyendo el HTML'
    ]
  }

  if (!findings.length) findings.push('⚠ Sin datos suficientes para evaluar indexación.')

  const s = clamp(score, 0, 100)
  return {
    analyzer: 'indexation',
    score: s,
    severity: scoreToSeverity(s),
    summary: `Indexación: ${s}/100`,
    findings
  }
}