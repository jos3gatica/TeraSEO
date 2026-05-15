import { Badge } from './Badge'

const NAMES = {
  pagespeed:'PageSpeed', technical:'Técnico', content:'Contenido',
  authority:'Autoridad', indexation:'Indexación', sitemap:'Sitemap',
  local_seo:'SEO local', competitors:'Competidores',
}
const PHASE_LABEL = { quick_win: 'Quick Win', medium_term: 'Mediano plazo', structural: 'Estructural' }
const PHASE_COLOR = { quick_win: 'var(--color-success)', medium_term: 'var(--color-warning)', structural: 'var(--color-blue)' }

export function ActionPlan({ plan }) {
  if (!plan?.length) return <p style={{ color: 'var(--color-text-muted)' }}>No se detectaron acciones prioritarias.</p>

  return (
    <div className="ap-list">
      {plan.map((item, i) => {
        const pc = PHASE_COLOR[item.phase]
        return (
          <div key={i} className="ap-item">
            <div className="ap-hd">
              <div className="ap-hd-l">
                <span className="ap-num">{i + 1}</span>
                <strong>{NAMES[item.analyzer] || item.analyzer}</strong>
              </div>
              <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
                <Badge severity={item.severity} />
                <span className="badge" style={{ background: `color-mix(in srgb, ${pc} 14%, transparent)`, color: pc }}>
                  {PHASE_LABEL[item.phase]}
                </span>
              </div>
            </div>
            <p className="ap-find">{item.findings?.[0]}</p>
            <div className="ap-meta">
              <span>Esfuerzo: <strong>{item.effort}</strong></span>
              <span>Impacto: <strong>{item.impact}</strong></span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
