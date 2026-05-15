import { clamp, scoreToSeverity } from '../lib/utils'

function getMetaContent(html, name) {
  const re1 = new RegExp(`<meta[^>]+name=["']${name}["'][^>]+content=["']([^"']+)["']`, 'i')
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${name}["']`, 'i')
  return html.match(re1)?.[1] || html.match(re2)?.[1] || ''
}

function getPropertyContent(html, prop) {
  const re1 = new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i')
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, 'i')
  return html.match(re1)?.[1] || html.match(re2)?.[1] || ''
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

export async function runTechnical(url) {
  let score = 100
  let findings = []

  try {
    const [htmlRes, live] = await Promise.all([
      fetch('https://r.jina.ai/' + url, { headers: { Accept: 'text/html' } }),
      safeFetchLive(url),
    ])

    const html = await htmlRes.text()
    const finalUrl = live.finalUrl || url
    const status = live.status
    const xRobots = live.xRobots

    // HTTPS
    if (finalUrl.startsWith('https://')) {
      findings.push('✓ HTTPS activo.')
    } else {
      score -= 20
      findings.push('✗ Sin HTTPS.')
    }

    // HTTP status
    if (live.ok && status != null) {
      if (status >= 200 && status < 300) {
        findings.push(`✓ Estado HTTP final: ${status}.`)
      } else if (status >= 300 && status < 400) {
        score -= 12
        findings.push(`⚠ URL termina en redirección (${status}).`)
      } else {
        score -= 20
        findings.push(`✗ Estado HTTP problemático (${status}).`)
      }
    } else {
      findings.push('⚠ No se pudo verificar estado HTTP real (proxy-live no configurado o bloqueado).')
    }

    // X-Robots-Tag
    if (live.ok && xRobots) {
      if (/noindex/i.test(xRobots) || /\bnone\b/i.test(xRobots)) {
        score -= 30
        findings.push(`✗ CRÍTICO: X-Robots-Tag bloquea indexación (${xRobots}).`)
      } else {
        findings.push(`✓ X-Robots-Tag sin restricciones: ${xRobots}.`)
      }
    }

    // <title>
    const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    if (!tm) {
      score -= 15
      findings.push('✗ Sin <title>.')
    } else {
      const t = tm[1].replace(/<[^>]+>/g, '').trim()
      if (t.length > 65) {
        score -= 5
        findings.push(`⚠ <title> largo (${t.length}c): ${t.slice(0, 50)}…`)
      } else if (t.length < 10) {
        score -= 8
        findings.push(`⚠ <title> muy corto (${t.length}c): ${t}`)
      } else {
        findings.push(`✓ <title> OK (${t.length}c): ${t.slice(0, 50)}`)
      }
    }

    // Meta description
    const metaDesc = getMetaContent(html, 'description')
    if (!metaDesc) {
      score -= 10
      findings.push('✗ Sin meta description.')
    } else {
      const l = metaDesc.length
      if (l > 160) {
        score -= 5
        findings.push(`⚠ Meta description larga (${l}c).`)
      } else if (l < 50) {
        score -= 3
        findings.push(`⚠ Meta description corta (${l}c).`)
      } else {
        findings.push(`✓ Meta description OK (${l}c).`)
      }
    }

    // H1
    const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)]
    if (!h1s.length) {
      score -= 15
      findings.push('✗ Sin H1.')
    } else if (h1s.length > 1) {
      score -= 8
      findings.push(`⚠ ${h1s.length} H1 detectados (debe ser 1).`)
    } else {
      findings.push(`✓ H1 OK: ${h1s[0][1].replace(/<[^>]+>/g, '').trim().slice(0, 50)}`)
    }

    // H2
    const h2s = [...html.matchAll(/<h2[^>]*>/gi)]
    if (!h2s.length) {
      score -= 5
      findings.push('⚠ Sin H2 detectados.')
    } else {
      findings.push(`✓ H2 presentes: ${h2s.length}.`)
    }

    // Canonical
    const can = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)
    if (!can) {
      score -= 8
      findings.push('✗ Sin canonical.')
    } else {
      findings.push(`✓ Canonical: ${can[1].slice(0, 60)}`)
    }

    // Schema.org
    if (/application\/ld\+json/i.test(html)) {
      findings.push('✓ JSON-LD / Schema.org detectado.')
    } else {
      score -= 5
      findings.push('⚠ Sin Schema.org JSON-LD.')
    }

    // Open Graph
    const ogTitle = getPropertyContent(html, 'og:title')
    const ogDesc = getPropertyContent(html, 'og:description')
    const ogImage = getPropertyContent(html, 'og:image')
    if (ogTitle && ogDesc && ogImage) {
      findings.push('✓ Open Graph completo (título, descripción, imagen).')
    } else {
      score -= 5
      const missing = [
        !ogTitle && 'og:title',
        !ogDesc && 'og:description',
        !ogImage && 'og:image'
      ].filter(Boolean).join(', ')
      findings.push(`⚠ Open Graph incompleto; falta: ${missing}.`)
    }

    // Imágenes sin alt
    const images = [...html.matchAll(/<img[^>]+>/gi)]
    const noAlt = images.filter(m => !/alt=["'][^"']*["']/i.test(m[0]))
    if (noAlt.length > 0) {
      score -= Math.min(10, noAlt.length * 2)
      findings.push(`⚠ ${noAlt.length} imagen(es) sin atributo alt.`)
    } else if (images.length > 0) {
      findings.push(`✓ Todas las imágenes tienen alt (${images.length}).`)
    }

    // Viewport
    const viewport = getMetaContent(html, 'viewport')
    if (!viewport) {
      score -= 8
      findings.push('✗ Sin meta viewport (posible problema mobile).')
    } else {
      findings.push('✓ Meta viewport presente.')
    }

    // Lang
    const langMatch = html.match(/<html[^>]+lang=["']([^"']+)["']/i)
    if (langMatch) {
      findings.push(`✓ Atributo lang: ${langMatch[1]}.`)
    } else {
      score -= 3
      findings.push('⚠ Sin atributo lang en <html>.')
    }

  } catch (e) {
    score = 35
    findings = [
      '✗ No se pudo rastrear la página.',
      e.message?.slice(0, 80) || 'Error desconocido'
    ]
  }

  const s = clamp(score, 0, 100)
  return {
    analyzer: 'technical',
    score: s,
    severity: scoreToSeverity(s),
    summary: `Salud técnica: ${s}/100`,
    findings
  }
}