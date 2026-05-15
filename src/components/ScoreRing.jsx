import { severityColor } from '../lib/utils'

export function ScoreRing({ score, severity, size = 160 }) {
  const r = (size / 2) - 10
  const circ = 2 * Math.PI * r
  const offset = circ - (score / 100) * circ
  const c = severityColor(severity)
  const cx = size / 2

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={cx} cy={cx} r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth="13" />
        <circle cx={cx} cy={cx} r={r} fill="none" stroke={c} strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.16,1,.3,1)' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      }}>
        <span style={{ fontSize: '2.3rem', fontWeight: 900, letterSpacing: '-.05em', lineHeight: 1, color: c }}>
          {score}
        </span>
        <span style={{ fontSize: '.7rem', color: 'var(--color-text-faint)', textTransform: 'uppercase', letterSpacing: '.08em' }}>
          /100
        </span>
      </div>
    </div>
  )
}
