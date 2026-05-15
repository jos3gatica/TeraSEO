import { scoreToSeverity } from './utils'

const WEIGHTS = {
  pagespeed: 0.25, technical: 0.20, content: 0.20, authority: 0.15,
  indexation: 0.07, sitemap: 0.05, local_seo: 0.05, competitors: 0.03,
}

export function calculateWeightedScore(results) {
  let total = 0
  results.forEach(r => { total += r.score * (WEIGHTS[r.analyzer] ?? 0) })
  total = Math.round(Math.min(Math.max(total, 0), 100))
  return { total, severity: scoreToSeverity(total) }
}

const EFFORT = { technical:'Bajo', pagespeed:'Medio', authority:'Alto', content:'Medio', local_seo:'Bajo', competitors:'Alto', sitemap:'Bajo', indexation:'Bajo' }
const IMPACT = { technical:'Alto', pagespeed:'Muy alto', authority:'Alto', content:'Alto', local_seo:'Medio', competitors:'Medio', sitemap:'Medio', indexation:'Alto' }
const SEV_ORDER = { high:0, medium:1, low:2, ok:3 }

export function buildActionPlan(results) {
  return [...results]
    .filter(r => r.severity !== 'ok')
    .sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity])
    .map(r => ({
      ...r,
      effort: EFFORT[r.analyzer] ?? 'Medio',
      impact: IMPACT[r.analyzer] ?? 'Medio',
      phase:  EFFORT[r.analyzer] === 'Bajo' ? 'quick_win'
            : EFFORT[r.analyzer] === 'Medio' ? 'medium_term' : 'structural',
    }))
}

export function buildNarrative(ws, results) {
  const issues = [...results]
    .filter(r => r.severity === 'high' || r.severity === 'medium')
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)

  if (!issues.length)
    return `Score ponderado: ${ws.total}/100. El sitio muestra un estado saludable. Sigue monitoreando y refuerza contenido de forma sistemática.`

  let out = `Score ponderado: ${ws.total}/100. Diagnóstico directo:\n\n`
  issues.forEach(i => {
    out += (i.severity === 'high' ? '🔴 ALTO' : '🟡 MEDIO') + ' — ' + i.summary + '\n'
    if (i.findings?.[0]) out += '  → ' + i.findings[0] + '\n'
    out += '\n'
  })
  const ps = results.find(r => r.analyzer === 'pagespeed')
  if (ps && ps.score < 70)
    out += `⚡ PageSpeed real: ${ps.score}/100. Cada segundo extra de carga reduce conversiones ~7%.\n\n`
  out += 'Plan: resuelve primero los ALTO (quick wins técnicos toman 1-2 días), luego refuerza contenido y autoridad.'
  return out
}
