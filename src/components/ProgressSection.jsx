export function ProgressSection({ items }) {
  const done = items.filter(i => i.status === 'done' || i.status === 'error').length
  const pct  = Math.round((done / items.length) * 100)

  return (
    <div style={{ marginTop: '1.1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '.4rem' }}>
        <span style={{ fontSize: '.85rem', color: 'var(--color-text-muted)' }}>
          Ejecutando {done}/{items.length} módulos…
        </span>
        <span style={{ fontSize: '.85rem', fontWeight: 700, color: 'var(--color-primary)' }}>{pct}%</span>
      </div>
      <div className="prog-bar"><span style={{ width: `${pct}%` }} /></div>
      <div className="prog-list">
        {items.map(it => {
          const icon = it.status === 'done' ? '✓' : it.status === 'error' ? '✗' : it.status === 'running' ? '⟳' : '·'
          const cls  = it.status === 'done' ? 'done' : it.status === 'error' ? 'err' : ''
          const st   = { pending: 'En espera', running: 'Analizando…', done: 'Listo', error: 'Error' }[it.status]
          return (
            <div key={it.key} className="prog-item">
              <span style={{
                color: it.status === 'done' ? 'var(--color-success)'
                     : it.status === 'error' ? 'var(--color-error)'
                     : it.status === 'running' ? 'var(--color-primary)' : 'var(--color-text-faint)',
                animation: it.status === 'running' ? 'spin .9s linear infinite' : undefined,
                display: 'inline-flex',
              }}>{icon}</span>
              <span className={`prog-label ${cls}`}>{it.label}</span>
              <span className="prog-st">{st}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
