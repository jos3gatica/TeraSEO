import { clamp, scoreToSeverity, extractHostname } from '../lib/utils'

const STOPWORDS = new Set([
  'para','como','este','esta','estos','estas','desde','hasta','sobre','entre',
  'pero','porque','tambien','también','solo','sólo','más','menos',
  'that','with','from','your','this','have','will','http','https','www','com'
])

function cleanText(text = '') {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function words(text = '') {
  return cleanText(text).split(' ').filter(Boolean)
}

function topTerms(text, limit = 8) {
  const freq = new Map()
  for (const w of words(text)) {
    if (w.length < 4 || STOPWORDS.has(w)) continue
    freq.set(w, (freq.get(w) || 0) + 1)
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term, count]) => ({ term, count }))
}

function getSectionWordCounts(html) {
  const headingRegex = /<(h2|h3)[^>]*>([\s\S]*?)<\/\1>/gi
  const matches = [...html.matchAll(headingRegex)]

  if (!matches.length) return []

  const sections = []
  for (let i = 0; i < matches.length; i++) {
    const current = matches[i]
    const next = matches[i + 1]
    const start = current.index + current[0].length
    const end = next ? next.index : html.length
    const sectionHtml = html.slice(start, end).replace(/<[^>]+>/g, ' ')
    const wc = words(sectionHtml).length
    const title = current[2].replace(/<[^>]+>/g, '').trim()
    sections.push({ title, wc, tag: current[1].toLowerCase() })
  }
  return sections
}

export async function runContent(url) {
  let score = 70
  let findings = []

  try {
    const [htmlRes, textRes] = await Promise.all([
      fetch('https://r.jina.ai/' + url, { headers: { Accept: 'text/html' } }),
      fetch('https://r.jina.ai/' + url, { headers: { Accept: 'text/plain' } }),
    ])

    const html = await htmlRes.text()
    const text = await textRes.text()
    const hostname = extractHostname(url)

    const wc = words(text).length
    if (wc < 300) {
      score -= 30
      findings.push(`✗ Thin content: ${wc} palabras.`)
    } else if (wc < 600) {
      score -= 15
      findings.push(`⚠ Contenido escaso: ${wc} palabras.`)
    } else {
      findings.push(`✓ Contenido: ${wc} palabras.`)
    }

    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10)
    const avgSentence = sentences.length ? Math.round(wc / sentences.length) : 0
    if (avgSentence > 30) {
      score -= 10
      findings.push(`⚠ Frases largas: ~${avgSentence} palabras/oración.`)
    } else if (avgSentence > 0) {
      findings.push(`✓ Legibilidad razonable: ~${avgSentence} palabras/oración.`)
    }

    const paragraphs = html
      .match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || []
    const longParagraphs = paragraphs.filter(p => words(p.replace(/<[^>]+>/g, ' ')).length > 90).length
    if (longParagraphs > 0) {
      score -= Math.min(10, longParagraphs * 2)
      findings.push(`⚠ ${longParagraphs} párrafo(s) demasiado largos.`)
    } else {
      findings.push('✓ Párrafos con longitud razonable.')
    }

    const h2 = (html.match(/<h2\b/gi) || []).length
    const h3 = (html.match(/<h3\b/gi) || []).length
    if (!h2) {
      score -= 10
      findings.push('✗ Sin subtítulos H2 detectados.')
    } else {
      findings.push(`✓ Estructura: ${h2} H2, ${h3} H3.`)
    }

    const sections = getSectionWordCounts(html)
    const thinSections = sections.filter(s => s.wc < 80)
    if (sections.length) {
      if (thinSections.length) {
        score -= Math.min(12, thinSections.length * 3)
        findings.push(`⚠ ${thinSections.length} sección(es) con poco desarrollo (<80 palabras).`)
      } else {
        findings.push('✓ Secciones con desarrollo suficiente.')
      }
    }

    const anchors = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>/gi)]
    const internalLinks = anchors.filter(m => {
      const href = m[1]
      return href.startsWith('/') || href.includes(hostname)
    }).length

    if (internalLinks < 2) {
      score -= 8
      findings.push(`⚠ Pocos enlaces internos: ${internalLinks}.`)
    } else {
      findings.push(`✓ Enlaces internos detectados: ${internalLinks}.`)
    }

    const imgs = [...html.matchAll(/<img\b[^>]*>/gi)]
    const imgsWithoutAlt = imgs.filter(m => !/alt\s*=/.test(m[0])).length
    if (imgs.length) {
      if (imgsWithoutAlt > 0) {
        score -= Math.min(10, imgsWithoutAlt * 2)
        findings.push(`⚠ ${imgsWithoutAlt} imagen(es) sin alt.`)
      } else {
        findings.push(`✓ Imágenes con alt: ${imgs.length}.`)
      }
    }

    const top = topTerms(text, 5)
    if (top.length) {
      findings.push(`✓ Términos dominantes: ${top.map(t => t.term).join(', ')}.`)
    }

  } catch (e) {
    score = 40
    findings = ['✗ Error análisis de contenido.', e.message?.slice(0, 80)]
  }

  const s = clamp(score, 0, 100)

  return {
    analyzer: 'content',
    score: s,
    severity: scoreToSeverity(s),
    summary: `Calidad de contenido: ${s}/100`,
    findings
  }
}