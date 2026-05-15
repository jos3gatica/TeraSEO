import { clamp, scoreToSeverity, extractHostname } from '../lib/utils'

function stripTags(s = '') {
  return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

function getTitle(html) {
  return html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || ''
}

function getH1(html) {
  return html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, '').trim() || ''
}

function safeJsonParse(text) {
  try { return JSON.parse(text) } catch { return null }
}

function flattenJsonLdBlocks(html) {
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  return blocks
    .map(m => safeJsonParse(m[1]))
    .flatMap(obj => {
      if (!obj) return []
      if (Array.isArray(obj)) return obj
      if (obj['@graph'] && Array.isArray(obj['@graph'])) return obj['@graph']
      return [obj]
    })
}

function textHasAny(text, patterns) {
  return patterns.some(p => p.test(text))
}

export async function runLocalSeo(url) {
  let score = 25
  let findings = []

  try {
    const [htmlRes, textRes] = await Promise.all([
      fetch('https://r.jina.ai/' + url, { headers: { Accept: 'text/html' } }),
      fetch('https://r.jina.ai/' + url, { headers: { Accept: 'text/plain' } }),
    ])

    const html = await htmlRes.text()
    const text = await textRes.text()
    const host = extractHostname(url)

    const title = stripTags(getTitle(html))
    const h1 = stripTags(getH1(html))
    const combined = `${title} ${h1} ${text}`

    const jsonLdItems = flattenJsonLdBlocks(html)
    const localSchemas = jsonLdItems.filter(item => {
      const t = item?.['@type']
      if (!t) return false
      const types = Array.isArray(t) ? t : [t]
      return types.some(x =>
        /LocalBusiness|Restaurant|Store|Dentist|MedicalClinic|Attorney|RealEstateAgent|AutoRepair|HomeAndConstructionBusiness/i.test(x)
      )
    })

    if (jsonLdItems.length) {
      findings.push(`✓ JSON-LD detectado: ${jsonLdItems.length} bloque(s)/nodo(s).`)
      score += 10
    } else {
      findings.push('✗ Sin Schema.org JSON-LD.')
      score -= 5
    }

    if (localSchemas.length) {
      score += 20
      const schema = localSchemas[0]
      const t = Array.isArray(schema['@type']) ? schema['@type'].join(', ') : schema['@type']
      findings.push(`✓ Schema local detectado: ${t}.`)

      if (schema.address) {
        score += 8
        findings.push('✓ Address en schema.')
      } else {
        findings.push('⚠ Sin address en schema.')
      }

      if (schema.telephone) {
        score += 6
        findings.push('✓ Telephone en schema.')
      } else {
        findings.push('⚠ Sin telephone en schema.')
      }

      if (schema.openingHours || schema.openingHoursSpecification) {
        score += 6
        findings.push('✓ Opening hours en schema.')
      } else {
        findings.push('⚠ Sin horario en schema.')
      }

      if (schema.geo?.latitude && schema.geo?.longitude) {
        score += 6
        findings.push('✓ Coordenadas geo en schema.')
      }

      if (schema.areaServed) {
        score += 5
        findings.push('✓ areaServed detectado.')
      }
    } else {
      findings.push('⚠ Sin LocalBusiness schema real.')
    }

    const phoneMatch = text.match(/(\+?\d[\d\s().-]{7,}\d)/)
    if (phoneMatch) {
      score += 8
      findings.push(`✓ Teléfono visible: ${phoneMatch[1].slice(0, 22)}.`)
    } else {
      findings.push('⚠ No se detectó teléfono visible.')
    }

    const addressHints = textHasAny(combined, [
      /\b(calle|avenida|av\.|pasaje|street|st\.|road|rd\.|address|direcci[oó]n)\b/i,
      /\b(ciudad|city|regi[oó]n|region|comuna|provincia|postal|zip)\b/i,
      /\b\d{4,6}\b/
    ])

    if (addressHints) {
      score += 8
      findings.push('✓ Señales de dirección/localización visibles.')
    } else {
      findings.push('⚠ No se detectó dirección clara.')
    }

    const hasMap =
      /google\.com\/maps/i.test(html) ||
      /maps\.google/i.test(html) ||
      /iframe[\s\S]+maps/i.test(html)

    if (hasMap) {
      score += 8
      findings.push('✓ Google Maps/embed detectado.')
    } else {
      findings.push('⚠ Sin mapa embebido o enlace visible a Maps.')
    }

    const localIntent = textHasAny(`${title} ${h1}`, [
      /\b(en|cerca de|near|desde|servicio en|servicios en)\b/i,
      /\b(valdivia|santiago|madrid|barcelona|buenos aires|miami|mexico|bogota)\b/i
    ])

    if (localIntent) {
      score += 8
      findings.push('✓ Señales de intención local en title/H1.')
    } else {
      findings.push('⚠ Sin intención local clara en title/H1.')
    }

    if (/og:locale/i.test(html)) {
      score += 4
      findings.push('✓ og:locale presente.')
    }

    const hreflangCount = [...html.matchAll(/hreflang=/gi)].length
    if (hreflangCount) {
      findings.push(`✓ hreflang detectado: ${hreflangCount}.`)
      score += 4
    }

    const footerNap = /<footer[\s\S]{0,500}(tel|phone|contact|direcci[oó]n|address)/i.test(html)
    if (footerNap) {
      score += 5
      findings.push('✓ NAP parcial visible en footer/contacto.')
    }

    if (!phoneMatch && !addressHints && !localSchemas.length) {
      score -= 15
      findings.push(`✗ El sitio ${host} casi no muestra señales claras de negocio local.`)
    }

  } catch (e) {
    score = 25
    findings = ['✗ Error SEO local.', e.message?.slice(0, 80)]
  }

  const s = clamp(score, 0, 100)

  return {
    analyzer: 'local_seo',
    score: s,
    severity: scoreToSeverity(s),
    summary: `SEO local: ${s}/100`,
    findings
  }
}