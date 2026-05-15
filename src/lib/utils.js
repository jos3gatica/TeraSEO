export function normalizeUrl(u) {
  u = u.trim()
  return /^https?:\/\//i.test(u) ? u : 'https://' + u
}

export function extractHostname(u) {
  try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u }
}

export function scoreToSeverity(s) {
  if (s >= 80) return 'ok'
  if (s >= 60) return 'low'
  if (s >= 40) return 'medium'
  return 'high'
}

export function severityLabel(s) {
  return { ok: 'BIEN', low: 'BAJO', medium: 'MEDIO', high: 'ALTO' }[s] || s
}

export function severityColor(s) {
  return {
    ok:     'var(--color-success)',
    low:    'var(--color-blue)',
    medium: 'var(--color-warning)',
    high:   'var(--color-error)',
  }[s] || 'var(--color-text-muted)'
}

export function clamp(v, a, b) { return Math.min(Math.max(v, a), b) }
