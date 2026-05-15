import { useState, useCallback } from 'react'
import { normalizeUrl, extractHostname } from '../lib/utils'
import { runPageSpeed }   from '../analyzers/pagespeed'
import { runTechnical }   from '../analyzers/technical'
import { runContent }     from '../analyzers/content'
import { runSitemap }     from '../analyzers/sitemap'
import { runIndexation }  from '../analyzers/indexation'
import { runLocalSeo }    from '../analyzers/localSeo'
import { runAuthority }   from '../analyzers/authority'
import { runCompetitors } from '../analyzers/competitors'
import { calculateWeightedScore, buildActionPlan, buildNarrative } from '../lib/scoring'

export const ANALYZERS = [
  { key: 'pagespeed',   label: 'PageSpeed real',       fn: runPageSpeed },
  { key: 'technical',   label: 'Rastreo técnico',       fn: runTechnical },
  { key: 'content',     label: 'Contenido',             fn: runContent },
  { key: 'sitemap',     label: 'Sitemap',               fn: runSitemap },
  { key: 'indexation',  label: 'Indexación',            fn: runIndexation },
  { key: 'local_seo',   label: 'SEO local',             fn: runLocalSeo },
  { key: 'authority',   label: 'Autoridad de dominio',  fn: runAuthority },
  { key: 'competitors', label: 'Competidores',          fn: runCompetitors },
]

export function useAnalysis() {
  const [status,   setStatus]   = useState('idle')
  const [progress, setProgress] = useState([])
  const [result,   setResult]   = useState(null)
  const [error,    setError]    = useState('')

  const analyze = useCallback(async (rawUrl) => {
    const url = normalizeUrl(rawUrl)
    setStatus('running'); setError(''); setResult(null)
    setProgress(ANALYZERS.map(a => ({ key: a.key, label: a.label, status: 'pending' })))
    const t0 = Date.now()

    const promises = ANALYZERS.map(async (a) => {
      setProgress(p => p.map(x => x.key === a.key ? { ...x, status: 'running' } : x))
      try {
        const r = await a.fn(url)
        setProgress(p => p.map(x => x.key === a.key ? { ...x, status: 'done' } : x))
        return r
      } catch (e) {
        setProgress(p => p.map(x => x.key === a.key ? { ...x, status: 'error' } : x))
        return { analyzer: a.key, score: 0, severity: 'high',
          summary: 'Error: ' + e.message?.slice(0, 60), findings: [String(e.message)] }
      }
    })

    const results = await Promise.all(promises)
    const score   = calculateWeightedScore(results)
    const plan    = buildActionPlan(results)
    const narrative = buildNarrative(score, results)

    setResult({
      url, domain: extractHostname(url),
      generatedAt: new Date().toLocaleString('es-CL'),
      durationSeconds: ((Date.now() - t0) / 1000).toFixed(1),
      score, results, plan, narrative,
    })
    setStatus('complete')
  }, [])

  const reset = useCallback(() => {
    setStatus('idle'); setProgress([]); setResult(null); setError('')
  }, [])

  return { status, progress, result, error, analyze, reset }
}
