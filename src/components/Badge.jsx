import { severityLabel, severityColor } from '../lib/utils'

export function Badge({ severity, score }) {
  const c = severityColor(severity)
  return (
    <span className="badge" style={{
      background: `color-mix(in srgb, ${c} 14%, transparent)`,
      color: c,
    }}>
      {score != null && <>{score} </>}{severityLabel(severity)}
    </span>
  )
}
