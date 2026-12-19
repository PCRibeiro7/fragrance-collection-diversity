import {
  ArchiveRestore,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CopyCheck,
  Download,
  Eye,
  Info,
  LibraryBig,
  ListFilter,
  Menu,
  MoveHorizontal,
  Network,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { DuplicateReviewDialog } from './components/DuplicateReviewDialog'
import { AddFragranceDialog } from './components/AddFragranceDialog'
import { CaptureDialog } from './components/CaptureDialog'
import { DetailsPanel } from './components/DetailsPanel'
import { EditFragranceDialog } from './components/EditFragranceDialog'
import { Modal } from './components/Modal'
import { PreviewFragranceDialog } from './components/PreviewFragranceDialog'
import { createBackup, restoreBackup, validateBackup, type BackupPreview } from './data/backup'
import { useDatabaseSnapshot } from './data/useDatabaseSnapshot'
import { buildGraphModel, groupOptions, visibleGraphElements } from './domain/graph'
import { displayName } from './domain/identity'
import { sampleCollection } from './data/sampleCollection'
import { MapSearch } from './components/MapSearch'
import type { SelectedGraphItem, SimilaritySource } from './domain/types'

const GraphView = lazy(() => import('./components/GraphView').then(({ GraphView }) => ({ default: GraphView })))

type SourceFilter = 'all' | SimilaritySource

const GROUP_RESOLUTION_KEY = 'scent-map-group-resolution'
const DEFAULT_GROUP_RESOLUTION = 1

function storedGroupResolution() {
  try {
    const value = Number(window.localStorage.getItem(GROUP_RESOLUTION_KEY))
    return value >= 0.4 && value <= 2.5 ? value : DEFAULT_GROUP_RESOLUTION
  } catch {
    return DEFAULT_GROUP_RESOLUTION
  }
}

function groupResolutionLabel(value: number) {
  if (value < 0.8) return 'Broad'
  if (value < 1.3) return 'Balanced'
  if (value < 1.9) return 'Detailed'
  return 'Most separate'
}

function closeOnEscape(event: KeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  event.currentTarget.open = false
  event.currentTarget.querySelector('summary')?.focus()
}

function App() {
  const [sample, setSample] = useState(false)
  return <Workspace key={String(sample)} sample={sample} toggleSample={() => setSample(!sample)} />
}

function Workspace({ sample, toggleSample }: { sample: boolean; toggleSample: () => void }) {
  const snapshot = useDatabaseSnapshot()
  const { fragrances, captures, observations, loading } = sample ? sampleCollection : snapshot
  const [showAdd, setShowAdd] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [showDuplicates, setShowDuplicates] = useState(false)
  const [historyEventId, setHistoryEventId] = useState<string>()
  const [editTarget, setEditTarget] = useState<string | null>(null)
  const [duplicatePair, setDuplicatePair] = useState<[string, string]>()
  const [captureTarget, setCaptureTarget] = useState<{ id: string; source?: SimilaritySource } | null>(null)
  const [selected, setSelected] = useState<SelectedGraphItem>(null)
  const [showContext, setShowContext] = useState(true)
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')
  const [groupResolution, setGroupResolution] = useState(storedGroupResolution)
  const [clusterFocus, setClusterFocus] = useState<number | 'all'>('all')
  const [search, setSearch] = useState('')
  const [showGuide, setShowGuide] = useState(false)
  const [backupPreview, setBackupPreview] = useState<BackupPreview | null>(null)
  const [backupError, setBackupError] = useState('')
  const [restoring, setRestoring] = useState(false)
  const [toast, setToast] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const importRef = useRef<HTMLInputElement>(null)
  const filtersRef = useRef<HTMLDetailsElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const closeMenuRef = useRef<HTMLButtonElement>(null)
  const calibrationRef = useRef<HTMLDetailsElement>(null)

  const owned = useMemo(
    () => fragrances.filter((item) => item.owned).sort((a, b) => displayName(a).localeCompare(displayName(b))),
    [fragrances],
  )
  const enabledSources = useMemo(
    () => new Set<SimilaritySource>(sourceFilter === 'all' ? ['fragrantica', 'parfumo'] : [sourceFilter]),
    [sourceFilter],
  )
  const graphModel = useMemo(
    () => buildGraphModel(fragrances, observations, enabledSources, groupResolution),
    [enabledSources, fragrances, groupResolution, observations],
  )
  const clusterOptions = useMemo(() => groupOptions(graphModel), [graphModel])
  const visible = useMemo(() => visibleGraphElements(graphModel, showContext, clusterFocus), [graphModel, showContext, clusterFocus])
  const filterCount = Number(sourceFilter !== 'all') + Number(!showContext) + Number(clusterFocus !== 'all')
  const capturedKeys = useMemo(
    () => new Set(captures.map((capture) => `${capture.rootFragranceId}:${capture.source}`)),
    [captures],
  )
  const fullyCovered = owned.filter(
    (item) => capturedKeys.has(`${item.id}:fragrantica`) && capturedKeys.has(`${item.id}:parfumo`),
  ).length
  const selectedTarget = captureTarget ? fragrances.find((item) => item.id === captureTarget.id) : undefined
  const editingFragrance = editTarget ? fragrances.find((item) => item.id === editTarget) : undefined

  const handleSelect = useCallback((selection: SelectedGraphItem) => setSelected(selection), [])
  const openCapture = useCallback((id: string, source?: SimilaritySource) => {
    setCaptureTarget({ id, source })
    setSidebarOpen(false)
  }, [])

  function resetFilters() {
    setSourceFilter('all')
    setShowContext(true)
    setClusterFocus('all')
    if (filtersRef.current) filtersRef.current.open = false
  }

  function selectFragrance(id: string) {
    if (!visible.nodes.some((node) => node.id === id)) {
      setClusterFocus('all')
      setShowContext(true)
    }
    setSearch('')
    setSelected({ type: 'node', id })
    setSidebarOpen(false)
  }

  useEffect(() => {
    if (sample) return
    try {
      window.localStorage.setItem(GROUP_RESOLUTION_KEY, String(groupResolution))
    } catch {
      // Grouping still works when browser preference storage is unavailable.
    }
  }, [groupResolution, sample])

  useEffect(() => {
    function closePopovers(event: Event) {
      for (const panel of [calibrationRef.current, filtersRef.current]) {
        if (panel?.open && event.target instanceof Node && !panel.contains(event.target)) panel.open = false
      }
    }
    document.addEventListener('pointerdown', closePopovers)
    document.addEventListener('focusin', closePopovers)
    return () => {
      document.removeEventListener('pointerdown', closePopovers)
      document.removeEventListener('focusin', closePopovers)
    }
  }, [])

  useEffect(() => {
    if (!sidebarOpen) return
    const desktop = window.matchMedia('(min-width: 956px)')
    const menu = menuRef.current
    const close = () => setSidebarOpen(false)
    closeMenuRef.current?.focus()
    desktop.addEventListener('change', close)
    return () => {
      desktop.removeEventListener('change', close)
      menu?.focus()
    }
  }, [sidebarOpen])

  useEffect(() => {
    function dismiss(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      if (sidebarOpen) setSidebarOpen(false)
      else setSelected(null)
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [sidebarOpen])

  function flash(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  async function exportData() {
    const backup = await createBackup()
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `scent-map-backup-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    flash('Backup downloaded')
  }

  async function readImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      setBackupError('')
      setBackupPreview(validateBackup(JSON.parse(await file.text())))
    } catch (caught) {
      setBackupError(caught instanceof Error ? caught.message : 'Could not read this backup.')
      setBackupPreview(null)
    }
  }

  async function confirmRestore() {
    if (!backupPreview) return
    try {
      setRestoring(true)
      await restoreBackup(backupPreview.backup)
      setSelected(null)
      setSearch('')
      resetFilters()
      setBackupPreview(null)
      flash('Backup restored')
    } catch (caught) {
      setBackupError(caught instanceof Error ? caught.message : 'Could not restore this backup.')
    } finally {
      setRestoring(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar" inert={sidebarOpen}>
        <div className="page-heading">
          <button ref={menuRef} className="icon-button mobile-menu" type="button" onClick={() => setSidebarOpen(true)} aria-label="Open collection" aria-expanded={sidebarOpen}>
            <Menu size={22} />
          </button>
          <Network size={22} className="map-symbol" />
          <h1>{sample ? 'Sample map' : <><span className="desktop-title">Similarity map</span><span className="mobile-title">Scent Map</span></>}</h1>
          {sample && <span className="sample-badge">Read only</span>}
        </div>
        <div className="topbar__actions">
          {sample ? (
            <button type="button" className="button button--primary" onClick={toggleSample}><X size={17} /> Exit sample</button>
          ) : (
            <>
              <button className="button button--quiet preview-button" type="button" disabled={loading} onClick={() => setShowPreview(true)} aria-label="Preview a fragrance" title="Preview a fragrance">
                <Eye size={17} /><span>Preview<span className="preview-long-label"> fragrance</span></span>
              </button>
              <button className="button button--primary" type="button" onClick={() => setShowAdd(true)} aria-label="Add fragrance">
                <Plus size={18} /><span>Add<span className="long-label"> fragrance</span></span>
              </button>
              <input ref={importRef} hidden type="file" accept="application/json,.json" onChange={readImport} />
            </>
          )}
        </div>
      </header>

      <aside className={`collection-sidebar ${sidebarOpen ? 'collection-sidebar--open' : ''}`} aria-label="Collection">
        <div className="brand-lockup">
          <img className="brand-mark" src={`${import.meta.env.BASE_URL}brand/scent-map-mark.svg`} width="44" height="44" alt="" />
          <strong>Scent Map</strong>
          <button ref={closeMenuRef} className="icon-button mobile-menu" type="button" onClick={() => setSidebarOpen(false)} aria-label="Close collection"><X size={20} /></button>
        </div>
        <div className="sidebar-heading">
          <LibraryBig size={18} />
          <h2>{sample ? 'Sample collection' : 'My collection'}</h2>
          <span className="count-badge">{owned.length}</span>
        </div>

        {owned.length > 0 && (
          <div className="coverage-card">
            <div className="coverage-card__top">
              <span>Source coverage</span><b>{fullyCovered} of {owned.length}</b>
            </div>
            <div className="progress-track"><span style={{ width: `${(fullyCovered / owned.length) * 100}%` }} /></div>
            <p>Fragrances with both lists saved</p>
          </div>
        )}
        <div className="collection-list">
          {owned.map((fragrance) => (
            <button
              type="button"
              aria-pressed={selected?.type === 'node' && selected.id === fragrance.id}
              className="collection-item"
              key={fragrance.id}
              onClick={() => selectFragrance(fragrance.id)}
            >
              <span className="bottle-glyph" aria-hidden="true">{fragrance.name.slice(0, 1).toUpperCase()}</span>
              <span className="collection-item__name">
                <b>{fragrance.name}</b><small>{fragrance.brand}{fragrance.variant ? ` · ${fragrance.variant}` : ''}</small>
                <span className="source-statuses">
                  {(['fragrantica', 'parfumo'] as const).map((source) => {
                    const saved = capturedKeys.has(`${fragrance.id}:${source}`)
                    const label = `${source === 'fragrantica' ? 'Fragrantica' : 'Parfumo'} list ${saved ? 'saved' : 'missing'}`
                    return <i key={source} className={saved ? 'done' : ''} title={label} aria-label={label}>{source[0].toUpperCase()}</i>
                  })}
                </span>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {!owned.length && !loading && (
            <div className="sidebar-empty">
              <svg width="92" height="56" viewBox="0 0 92 56" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 49h86M12 53h68M9 47V30q0-4 4-4h12q4 0 4 4v17M15 26v-5h8v5m-9-9h10v4H14zM9 33h20M9 42h20M35 47V21l5-5h12l5 5v26M42 16v-5h8v5M38 4h16v7H38zM40 26h12v14H40zM68 47a12 12 0 1 1 12 0M70 25v-4h8v4M69 18a5 5 0 1 1 10 0v3H69zM66 38q0 4 4 6" />
              </svg>
              <p>Your fragrances will appear here as you add them.</p>
            </div>
          )}
        </div>

        <div className="sidebar-footer">
          {!sample ? (
            <>
              <p className="sidebar-label">Tools</p>
              <button type="button" disabled={loading} onClick={() => { setHistoryEventId(undefined); setDuplicatePair(undefined); setShowDuplicates(true); setSidebarOpen(false) }}><CopyCheck size={17} /> Find duplicates</button>
              <button type="button" onClick={exportData}><Download size={17} /> Export backup</button>
              <button type="button" onClick={() => { setSidebarOpen(false); importRef.current?.click() }}><Upload size={17} /> Restore backup</button>
            </>
          ) : <p className="sample-note">Sample only. Your collection and settings stay unchanged.</p>}
          <div className="local-note"><ShieldCheck size={20} /><span>Private &amp; local<small>Stored in this browser</small></span></div>
        </div>
      </aside>
      {sidebarOpen && <div className="mobile-scrim" onClick={() => setSidebarOpen(false)} />}

      <main className="workspace" inert={sidebarOpen}>
        {loading ? <p role="status" className="loading">Loading collection…</p> : fragrances.length > 0 ? (
          <>
            <section className="graph-toolbar" aria-label="Map controls">
              <MapSearch value={search} onChange={setSearch} nodes={visible.nodes} onChoose={selectFragrance} />
              <details className="map-filters" ref={filtersRef} onKeyDown={closeOnEscape}>
                <summary><ListFilter size={17} /> Filters{filterCount > 0 && <b>{filterCount}</b>}<ChevronDown size={15} /></summary>
                <div className="graph-toolbar__filters">
                  <label className="map-filter">
                    <span>Evidence source</span>
                    <select value={sourceFilter} onChange={(event) => { setSourceFilter(event.target.value as SourceFilter); setClusterFocus('all') }}>
                      <option value="all">All sources</option>
                      <option value="fragrantica">Fragrantica</option>
                      <option value="parfumo">Parfumo</option>
                    </select>
                  </label>
                  <label className="map-filter">
                    <span>Show fragrances</span>
                    <select value={showContext ? 'all' : 'owned'} onChange={(event) => setShowContext(event.target.value === 'all')}>
                      <option value="all">Owned + context</option>
                      <option value="owned">Owned only</option>
                    </select>
                  </label>
                  <label className="map-filter">
                    <span>Focus group</span>
                    <select
                      aria-label="Focus similarity group"
                      title={clusterOptions.find((option) => option.cluster === clusterFocus)?.title}
                      value={clusterFocus}
                      onChange={(event) => setClusterFocus(event.target.value === 'all' ? 'all' : Number(event.target.value))}
                    >
                      <option value="all">All groups</option>
                      {clusterOptions.map(({ cluster, label, title }) => <option key={cluster} value={cluster} title={title}>{label}</option>)}
                    </select>
                  </label>
                  <button type="button" className="text-button" onClick={resetFilters} disabled={!filterCount}>Reset filters</button>
                </div>
              </details>
              <details ref={calibrationRef} className="group-calibration" onKeyDown={closeOnEscape}>
                <summary aria-label={`Group detail, ${groupResolutionLabel(groupResolution)}`} title="Group detail">
                  <SlidersHorizontal size={16} />
                  <span>{groupResolutionLabel(groupResolution)}</span>
                  <ChevronDown size={15} />
                </summary>
                <div className="group-calibration__panel">
                  <div className="group-calibration__heading"><strong>Group detail</strong><output aria-live="polite">{graphModel.clusters.length} {graphModel.clusters.length === 1 ? 'group' : 'groups'}</output></div>
                  <p>Choose how broadly related fragrances are grouped.</p>
                  <input
                    type="range"
                    min="0.4"
                    max="2.5"
                    step="0.1"
                    value={groupResolution}
                    aria-label="Group detail: broader groups to more separate groups"
                    aria-valuetext={`${groupResolutionLabel(groupResolution)}, resolution ${groupResolution.toFixed(1)}`}
                    onChange={(event) => { setGroupResolution(Number(event.target.value)); setClusterFocus('all') }}
                  />
                  <div className="group-calibration__scale"><span>Broader</span><span>More separate</span></div>
                  <div className="group-calibration__footer">
                    <span>{groupResolutionLabel(groupResolution)} · {groupResolution.toFixed(1)}</span>
                    <button type="button" disabled={groupResolution === DEFAULT_GROUP_RESOLUTION} onClick={() => { setGroupResolution(DEFAULT_GROUP_RESOLUTION); setClusterFocus('all') }}>Reset to default</button>
                  </div>
                </div>
              </details>
            </section>
            <div className="map-viewport">
              <Suspense fallback={<p className="loading" role="status">Drawing map…</p>}>
                <GraphView
                  model={graphModel}
                  showContext={showContext}
                  clusterFocus={clusterFocus}
                  search={search}
                  selected={selected}
                  onSelect={handleSelect}
                />
              </Suspense>
              {visible.nodes.length === 0 && <div className="no-results">
                <p>No fragrances match these filters.</p>
                <button className="button button--quiet" type="button" onClick={resetFilters}>Reset filters</button>
              </div>}
              <div className="map-stats">
                {visible.nodes.length} {visible.nodes.length === 1 ? 'fragrance' : 'fragrances'}
                <span>·</span>{visible.edges.length} {visible.edges.length === 1 ? 'link' : 'links'}
              </div>
            </div>
          </>
        ) : (
          <section className="empty-state">
            <div className="empty-content">
              <img className="still-life" src={`${import.meta.env.BASE_URL}brand/fragrance-still-life.webp`} width="1774" height="887" alt="" />
              <h2>Start your scent map</h2>
              <p>Add a fragrance you own, then use similarity lists from Fragrantica or Parfumo to see how your scents connect.</p>
              <button className="button button--primary" type="button" onClick={() => setShowAdd(true)}><Plus size={19} /> Add your first fragrance</button>
              <button className="text-button" type="button" onClick={toggleSample}>Explore a sample map <ArrowRight size={16} /></button>
            </div>
          </section>
        )}
        <footer className="map-footer">
          <div className="legend" aria-label="Map legend">
            <span><i className="legend-owned" /> Owned</span>
            <span><i className="legend-context" /> Context</span>
            <span><ArrowRight size={17} /> Reference</span>
            <span><MoveHorizontal size={17} /> Mutual</span>
          </div>
          <button className="text-button" type="button" aria-label="Map guide" onClick={() => setShowGuide(true)}>
            <CircleHelp size={17} /><span>Map guide</span>
          </button>
        </footer>
      </main>

      {showGuide && (
        <Modal title="How to read your map" eyebrow="Map guide" onClose={() => setShowGuide(false)}
          footer={<button type="button" className="button button--primary" onClick={() => setShowGuide(false)}>Got it</button>}>
          <div className="map-guide">
            <h3>Build your collection</h3>
            <p>Add a fragrance with its brand and name. Paste a list of similar scents from Fragrantica or Parfumo when you add it, or choose <b>Capture relationships</b> later.</p>
            <h3>Follow the connections</h3>
            <p><i className="legend-owned" /> Filled circles are fragrances you own. Colors group scents with similar connections.</p>
            <p><i className="legend-context" /> Outlined circles are other fragrances that give your collection context.</p>
            <p><ArrowRight size={18} /> An arrow points to a fragrance mentioned in a list. A double arrow means both fragrances reference each other.</p>
            <p>Thicker lines mean more sources or directions support the link. A missing link means you may need more evidence.</p>
            <h3>Explore the map</h3>
            <p>Select a fragrance or line for details. Drag to pan, scroll or pinch to zoom, and use Fit map to see the whole view.</p>
          </div>
        </Modal>
      )}

      {selected && !sidebarOpen && <DetailsPanel readOnly={sample} onSelect={(item) => {
        if (item?.type === 'node') selectFragrance(item.id)
        else handleSelect(item)
      }} key={`${selected.type}:${selected.id}`} selection={selected} model={graphModel} onClose={() => setSelected(null)} onCapture={openCapture} onEdit={(id) => { setEditTarget(id); setSidebarOpen(false) }} onHistory={(id) => { setHistoryEventId(id); setDuplicatePair(undefined); setShowDuplicates(true) }} />}
      {editingFragrance && <EditFragranceDialog key={editingFragrance.id} fragrance={editingFragrance} onClose={() => setEditTarget(null)} onSaved={(id) => { setSelected({ type: 'node', id }); flash('Fragrance updated') }} onReviewDuplicate={(pair) => { setEditTarget(null); setDuplicatePair(pair); setHistoryEventId(undefined); setShowDuplicates(true) }} />}
      {showDuplicates && <DuplicateReviewDialog initialPairIds={duplicatePair} initialEventId={historyEventId} onSelectFragrance={(id) => { setShowDuplicates(false); setSelected({ type: 'node', id }); setShowContext(true); setClusterFocus('all') }} fragrances={fragrances} captures={captures} observations={observations} onClose={() => setShowDuplicates(false)} onMerged={() => { setSelected(null); setClusterFocus('all') }} />}
      {showPreview && <PreviewFragranceDialog fragrances={fragrances} observations={observations} currentModel={graphModel} enabledSources={enabledSources} groupResolution={groupResolution} onClose={() => setShowPreview(false)} />}
      {showAdd && <AddFragranceDialog onClose={() => setShowAdd(false)} onSaved={(id) => { selectFragrance(id); flash('Fragrance saved') }} />}
      {selectedTarget && (
        <CaptureDialog
          root={selectedTarget}
          initialSource={captureTarget?.source}
          fragrances={fragrances}
          captures={captures}
          observations={observations}
          onClose={() => setCaptureTarget(null)}
        />
      )}

      {(backupPreview || backupError) && (
        <Modal
          error={backupPreview && backupError}
          dismissDisabled={restoring}
          title={backupPreview ? 'Restore local collection' : 'Backup could not be read'}
          eyebrow="Versioned JSON backup"
          onClose={() => { setBackupPreview(null); setBackupError('') }}
          footer={backupPreview ? (
            <>
              <button className="button button--quiet" type="button" disabled={restoring} onClick={() => { setBackupPreview(null); setBackupError('') }}>Cancel</button>
              <button className="button button--danger" type="button" disabled={restoring} onClick={confirmRestore}><ArchiveRestore size={16} /> {restoring ? 'Restoring…' : 'Replace local data'}</button>
            </>
          ) : <button className="button button--primary" type="button" onClick={() => setBackupError('')}>Close</button>}
        >
          {backupPreview ? (
            <div className="restore-preview">
              <Info size={20} />
              <p>Restoring replaces your Scent Map collection in this browser. Export a backup first if you want to keep your current data.</p>
              <div><span><b>{backupPreview.ownedCount}</b> owned</span><span><b>{backupPreview.fragranceCount}</b> total fragrances</span><span><b>{backupPreview.captureCount}</b> captures</span><span><b>{backupPreview.observationCount}</b> observations</span></div>
              <p>{backupPreview.dismissalCount} kept-separate decisions &middot; {backupPreview.mergeCount} merge events &middot; {backupPreview.aliasCount} recognized names. Restoring clears the local undo checkpoint.</p>
              <small>Exported {new Date(backupPreview.backup.exportedAt).toLocaleString()}</small>
            </div>
          ) : <p className="form-error" role="alert">{backupError}</p>}
        </Modal>
      )}

      {toast && <div className="toast" role="status"><Check size={16} /> {toast}</div>}
    </div>
  )
}

export default App
