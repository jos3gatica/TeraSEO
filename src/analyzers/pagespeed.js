import { clamp, scoreToSeverity } from '../lib/utils'

export async function runPageSpeed(url) {
  const API_KEY = import.meta.env.VITE_PAGESPEED_KEY ?? ''

  const p = new URLSearchParams({
    url,
    strategy: 'mobile',
    ...(API_KEY ? { key: API_KEY } : {}),
  })

  ;['performance', 'seo', 'accessibility', 'best-practices'].forEach((c) => {
    p.append('category', c)
  })

  const r = await fetch('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?' + p.toString())

  if (!r.ok) {
    throw new Error('PageSpeed HTTP ' + r.status)
  }

  const d = await r.json()

  if (d?.error) {
    throw new Error(d.error.message || 'Error en PageSpeed API')
  }

  const cats = d?.lighthouseResult?.categories ?? {}
  const aud = d?.lighthouseResult?.audits ?? {}

  const perf = Math.round((cats.performance?.score ?? 0.5) * 100)
  const seoS = Math.round((cats.seo?.score ?? 0.5) * 100)
  const a11y = Math.round((cats.accessibility?.score ?? 0.5) * 100)
  const bp = Math.round((cats['best-practices']?.score ?? 0.5) * 100)

  const score = Math.round(perf * 0.5 + seoS * 0.3 + a11y * 0.1 + bp * 0.1)

  const lcp = aud['largest-contentful-paint']?.displayValue ?? 'N/A'
  const cls = aud['cumulative-layout-shift']?.displayValue ?? 'N/A'
  const tbt = aud['total-blocking-time']?.displayValue ?? 'N/A'

  const opps = Object.values(aud)
    .filter((v) => v.score != null && v.score < 0.5 && v?.details?.type === 'opportunity')
    .slice(0, 3)
    .map((v) => 'Oportunidad: ' + v.title + (v?.details?.overallSavingsMs ? ' (~' + Math.round(v.details.overallSavingsMs) + 'ms)' : ''))

  const s = clamp(score, 0, 100)

  return {
    analyzer: 'pagespeed',
    score: s,
    severity: scoreToSeverity(s),
    summary: `PageSpeed real (móvil): ${s}/100`,
    findings: [
      `Rendimiento: ${perf}/100`,
      `SEO Lighthouse: ${seoS}/100`,
      `LCP: ${lcp} · CLS: ${cls} · TBT: ${tbt}`,
      ...opps,
      ...(API_KEY ? ['Usando API key propia de PageSpeed.'] : ['Usando cuota pública de PageSpeed.']),
    ],
  }
}