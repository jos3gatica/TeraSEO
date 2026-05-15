import { useState, useEffect } from 'react'
import { Logo }             from './components/Logo'
import { Badge }            from './components/Badge'
import { ScoreRing }        from './components/ScoreRing'
import { ProgressSection }  from './components/ProgressSection'
import { AnalyzerCard }     from './components/AnalyzerCard'
import { ActionPlan }       from './components/ActionPlan'
import { Charts }           from './components/Charts'
import { useAnalysis, ANALYZERS } from './hooks/useAnalysis'

export default function App() {
  const [url,   setUrl]   = useState('https://pagespeed.web.dev/')
  const [theme, setTheme] = useState(() =>
    matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  )
  const { status, progress, result, error, analyze } = useAnalysis()

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  function handleSubmit(e) {
    e.preventDefault()
    if (url.trim()) analyze(url)
  }

  return (
    <div className="app">
      {/* Topbar */}
      <header className="topbar">
        <div className="wrap topbar-in">
          <div className="brand">
            <Logo size={36} />
            <div>
              <div className="brand-name">TeraSEO</div>
              <div className="brand-sub">SEO real · Decisiones que salvan</div>
            </div>
          </div>
          <button className="icon-btn" onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')} aria-label="Cambiar tema">
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>
      </header>

      <main className="wrap">
        {/* Hero */}
        <section className="hero">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <span className="eyebrow">8 análisis en paralelo · PageSpeed real de Google</span>
            <h1>Mide el SEO real. Informe ejecutivo en minutos.</h1>
            <p className="lede">
              Pega una URL. TeraSEO lanza 8 módulos simultáneamente y entrega un
              diagnóstico con severidad y plan de acción priorizado.
            </p>
            <form className="sform" onSubmit={handleSubmit}>
              <input
                type="url" value={url} onChange={e => setUrl(e.target.value)}
                placeholder="https://teraseo.com" aria-label="URL a analizar"
                required disabled={status === 'running'}
              />
              <button type="submit" className="btn btn-p" disabled={status === 'running'}>
                {status === 'running'
                  ? <><span className="spin">⟳</span> Analizando…</>
                  : <>🔍 Analizar ahora</>
                }
              </button>
            </form>
            {error && <p className="err-msg">{error}</p>}
            {status === 'running' && <ProgressSection items={progress} />}
          </div>

          <aside className="card hero-r">
            <div className="kicker">Qué analiza TeraSEO</div>
            <div className="pill-row">
              {ANALYZERS.map(a => <span key={a.key} className="pill">{a.label}</span>)}
            </div>
            <div style={{ marginTop: '1.1rem', display: 'grid', gap: '.85rem' }}>
              <div>
                <strong>PageSpeed de Google, no genérico</strong>
                <p className="muted" style={{ fontSize: '.88rem' }}>Mismos datos que usa Google para rankear.</p>
              </div>
              <div>
                <strong>Diagnóstico directo con severidad</strong>
                <p className="muted" style={{ fontSize: '.88rem' }}>ALTO / MEDIO / BAJO — antídoto exacto, sin rodeos.</p>
              </div>
              <div>
                <strong>100% client-side · Sin backend (por ahora)</strong>
                <p className="muted" style={{ fontSize: '.88rem' }}>Funcional desde <code>npm run dev</code> en local.</p>
              </div>
            </div>
          </aside>
        </section>

        {/* Resultados */}
        {result && (
          <>
            <section className="sec">
              <div className="sec-hd">
                <div>
                  <h2>Score ponderado</h2>
                  <p className="sec-sub">{result.domain} · {result.generatedAt} · {result.durationSeconds}s</p>
                </div>
                <div className="row-g">
                  <button className="btn btn-s" onClick={() => analyze(url)}>⟳ Re-analizar</button>
                  <button className="btn btn-s" onClick={() => window.print()}>🖨 PDF / Imprimir</button>
                </div>
              </div>
              <div className="card score-lay">
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '.75rem' }}>
                  <ScoreRing score={result.score.total} severity={result.score.severity} size={170} />
                  <Badge severity={result.score.severity} />
                </div>
                <pre className="narrative">{result.narrative}</pre>
              </div>
            </section>

            <section className="sec">
              <Charts results={result.results} />
            </section>

            <section className="sec">
              <h2>Detalle por módulo</h2>
              <p className="sec-sub">Clic en cada módulo para ver los hallazgos completos.</p>
              <div className="az-grid">
                {result.results.map(r => <AnalyzerCard key={r.analyzer} result={r} />)}
              </div>
            </section>

            <section className="sec" style={{ paddingBottom: '3rem' }}>
              <h2>Plan de acción priorizado</h2>
              <p className="sec-sub">Ordenado por severidad + esfuerzo. Quick wins primero.</p>
              <ActionPlan plan={result.plan} />
            </section>
          </>
        )}
      </main>

      <footer className="footer">
        <div className="wrap footer-in">
          <span>TeraSEO — análisis SEO real · 100% client-side</span>
          <span>PageSpeed via Google Lighthouse API · Open PageRank API</span>
        </div>
      </footer>
    </div>
  )
}
