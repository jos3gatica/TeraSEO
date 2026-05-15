import { clamp, scoreToSeverity, extractHostname } from '../lib/utils'

function unique(arr) {
  return [...new Set(arr.filter(Boolean))]
}

function extractTagValues(xml, tag) {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'gi')
  return [...xml.matchAll(re)].map(m => m[1].trim())
}

function isAbsoluteUrl(u) {
  return u.startsWith('http://') || u.startsWith('https://')
}

async function tryFetchViaProxy(url) {
  try {
    const proxyUrl = `https://r.jina.ai/http://${url.replace(/^https?:\/\//, '')}`
    const r = await fetch(proxyUrl, { headers: { Accept: 'text/plain' } })
    if (!r.ok) return null
    const text = await r.text()
    return text || null
  } catch {
    return null
  }
}

export async function runSitemap(url) {
  let score = 25
  let findings = []

  const host = extractHostname(url)
  const sitemapCandidates = [
    `https://${host}/sitemap.xml`,
    `https://${host}/sitemap_index.xml`,
  ]
  const robotsUrl = `https://${host}/robots.txt`

  try {
    let sitemapUrl = ''
    let xml = ''

    // 1) sitemap comunes
    for (const candidate of sitemapCandidates) {
      const txt = await tryFetchViaProxy(candidate)
      if (txt && /<(urlset|sitemapindex)/i.test(txt)) {
        sitemapUrl = candidate
        xml = txt
        break
      }
    }

    // 2) robots.txt
    if (!xml) {
      const robots = await tryFetchViaProxy(robotsUrl)

      if (robots) {
        const declared = [...robots.matchAll(/^sitemap:\s*(.+)$/gim)].map(m => m[1].trim())
        const declaredUnique = unique(declared)

        if (declaredUnique.length) {
          findings.push(`✓ robots.txt declara ${declaredUnique.length} sitemap(s).`)

          for (const sm of declaredUnique) {
            const txt = await tryFetchViaProxy(sm)
            if (txt && /<(urlset|sitemapindex)/i.test(txt)) {
              sitemapUrl = sm
              xml = txt
              break
            }
          }
        } else {
          findings.push('⚠ robots.txt no declara Sitemap:.')
        }
      } else {
        findings.push('⚠ No se pudo leer robots.txt.')
      }
    }

    if (!xml) {
      findings.push('✗ No se encontró un sitemap XML válido.')
      findings.push('Prueba con /sitemap.xml, /sitemap_index.xml o declara el sitemap en robots.txt.')
      return {
        analyzer: 'sitemap',
        score: 20,
        severity: 'high',
        summary: 'Sitemap: 20/100',
        findings
      }
    }

    findings.push(`✓ Sitemap encontrado: ${sitemapUrl}`)

    const isIndex = /<sitemapindex/i.test(xml)
    const isUrlset = /<urlset/i.test(xml)

    if (isIndex) {
      const childSitemaps = extractTagValues(xml, 'loc')
      findings.push(`✓ Sitemap index detectado: ${childSitemaps.length} sitemap(s) hijo.`)

      if (childSitemaps.length > 50000) {
        score -= 15
        findings.push('✗ Sitemap index excede 50.000 locs.')
      } else {
        score += 15
      }

      const lastmods = extractTagValues(xml, 'lastmod')
      if (lastmods.length) {
        findings.push(`✓ lastmod en sitemap index: ${lastmods.length}.`)
        score += 5
      } else {
        findings.push('⚠ Sitemap index sin lastmod.')
      }

      // opcional: inspeccionar primer child sitemap
      const firstChild = childSitemaps[0]
      if (firstChild) {
        const childXml = await tryFetchViaProxy(firstChild)
        if (childXml && /<urlset/i.test(childXml)) {
          const childLocs = extractTagValues(childXml, 'loc')
          findings.push(`✓ Primer sitemap hijo contiene ${childLocs.length} URL(s).`)
          score += 5
        } else {
          findings.push('⚠ No se pudo validar el primer sitemap hijo.')
        }
      }
    }

    if (isUrlset) {
      const locs = extractTagValues(xml, 'loc')
      const lastmods = extractTagValues(xml, 'lastmod')
      const uniqueLocs = unique(locs)

      findings.push(`✓ URLs listadas: ${locs.length}.`)

      if (uniqueLocs.length !== locs.length) {
        score -= 8
        findings.push(`⚠ URLs duplicadas en sitemap: ${locs.length - uniqueLocs.length}.`)
      }

      if (locs.length > 50000) {
        score -= 20
        findings.push('✗ El sitemap supera 50.000 URLs; divídelo y usa sitemap index.')
      } else {
        score += 12
      }

      if (lastmods.length) {
        findings.push(`✓ Fechas lastmod: ${lastmods.length} entradas.`)
        score += 5
      } else {
        score -= 8
        findings.push('⚠ Sin lastmod.')
      }

      const nonAbsolute = locs.filter(u => !isAbsoluteUrl(u)).length
      if (nonAbsolute > 0) {
        score -= 10
        findings.push(`✗ ${nonAbsolute} URL(s) no absolutas.`)
      } else {
        findings.push('✓ URLs absolutas.')
      }

      const sample = uniqueLocs.slice(0, 5)
      findings.push(`✓ Muestra preparada: ${sample.length} URL(s).`)
      findings.push('⚠ Validación HTTP individual omitida en frontend por CORS; úsala con backend/proxy.')
    }

    if (/<priority>/i.test(xml) || /<changefreq>/i.test(xml)) {
      findings.push('⚠ priority/changefreq detectados; Google suele ignorarlos.')
    }

    score = clamp(score, 0, 100)

    return {
      analyzer: 'sitemap',
      score,
      severity: scoreToSeverity(score),
      summary: `Sitemap: ${score}/100`,
      findings
    }
  } catch (e) {
    score = 35
    findings.push(`⚠ No se pudo verificar sitemap. ${e.message?.slice(0, 80) || ''}`)

    return {
      analyzer: 'sitemap',
      score,
      severity: scoreToSeverity(score),
      summary: `Sitemap: ${score}/100`,
      findings
    }
  }
}