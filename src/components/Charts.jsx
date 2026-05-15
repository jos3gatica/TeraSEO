import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ResponsiveContainer,
  RadarChart, PolarGrid, PolarAngleAxis, Radar,
} from 'recharts'
import { severityColor } from '../lib/utils'

const NAMES = {
  pagespeed:'PageSpeed', technical:'Técnico', content:'Contenido',
  authority:'Autoridad', indexation:'Indexación', sitemap:'Sitemap',
  local_seo:'SEO Local', competitors:'Competidores',
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)',
      borderRadius: '8px', padding: '.6rem .8rem', fontSize: '.85rem' }}>
      <strong>{label}</strong><br />{payload[0].value}/100
    </div>
  )
}

export function Charts({ results }) {
  const bar   = results.map(r => ({ name: NAMES[r.analyzer] || r.analyzer, score: r.score, severity: r.severity }))
  const radar = results.map(r => ({ subject: NAMES[r.analyzer] || r.analyzer, score: r.score }))

  return (
    <div className="two-col">
      <div className="card">
        <h3>Scores por módulo</h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={bar} margin={{ top: 4, right: 8, bottom: 30, left: 0 }}>
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }} angle={-35} textAnchor="end" interval={0} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }} />
            <Tooltip content={<ChartTooltip />} />
            <Bar dataKey="score" radius={[5, 5, 0, 0]}>
              {bar.map((e, i) => <Cell key={i} fill={severityColor(e.severity)} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="card">
        <h3>Radar SEO</h3>
        <ResponsiveContainer width="100%" height={240}>
          <RadarChart data={radar}>
            <PolarGrid stroke="var(--color-border)" />
            <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }} />
            <Radar dataKey="score" stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.18} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
