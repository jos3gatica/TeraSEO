import { useState } from 'react'
import { Badge } from './Badge'
import { severityColor } from '../lib/utils'

const NAMES = {
  pagespeed:'PageSpeed', technical:'Técnico', content:'Contenido',
  authority:'Autoridad', indexation:'Indexación', sitemap:'Sitemap',
  local_seo:'SEO Local', competitors:'Competidores',
}

export function AnalyzerCard({ result }) {
  const [open, setOpen] = useState(false)
  const c = severityColor(result.severity)

  return (
    <div className="az-card">
      <button className="az-hd" onClick={() => setOpen(o => !o)}>
        <div>
          <div className="az-name">{NAMES[result.analyzer] || result.analyzer}</div>
          <div className="az-sum">{result.summary}</div>
        </div>
        <div className="az-right">
          <Badge severity={result.severity} score={result.score} />
          <span style={{ color: 'var(--color-text-faint)', fontSize: '.85rem' }}>{open ? '▲' : '▼'}</span>
        </div>
      </button>
      <div className="prog-bar" style={{ margin: '.55rem 0' }}>
        <span style={{ width: `${result.score}%`, background: c, transition: 'width 1s ease' }} />
      </div>
      {open && (
        <ul className="findings">
          {result.findings.map((f, i) => {
            const cls = f.startsWith('✗') ? 'err' : f.startsWith('⚠') ? 'warn' : f.startsWith('✓') ? 'ok' : ''
            return <li key={i} className={cls}>{f}</li>
          })}
        </ul>
      )}
    </div>
  )
}
