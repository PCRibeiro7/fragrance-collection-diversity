import { useDuplicateReviewState } from '../data/useDuplicateReviewState'
import { forgetAlias } from '../data/duplicateDecisions'
import { useState } from 'react'
import { Trash2, ArrowRight, ExternalLink, Link2, Network, Pencil, Plus, X } from 'lucide-react'
import { displayName } from '../domain/identity'
import { directNeighborIds, edgeDirections, findSharedNeighbors } from '../domain/graph'
import type { GraphModel, SelectedGraphItem, SimilaritySource } from '../domain/types'
import { deleteFragrance, setOwned } from '../data/repository'
import { CLUSTER_COLORS } from '../domain/colors'

interface DetailsPanelProps {
  selection: Exclude<SelectedGraphItem, null>
  model: GraphModel
  readOnly?: boolean
  onSelect?: (item: SelectedGraphItem) => void
  onClose: () => void
  onCapture: (fragranceId: string, source?: SimilaritySource) => void
  onHistory: (eventId: string) => void
  onEdit: (fragranceId: string) => void
}

export function DetailsPanel({ selection, model, readOnly, onSelect, onClose, onCapture, onHistory, onEdit }: DetailsPanelProps) {
  const reviewState = useDuplicateReviewState()
  const [aliasError, setAliasError] = useState('')
  const [aliasBusy, setAliasBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const fragranceById = new Map(model.nodes.map((node) => [node.id, node]))

  if (selection.type === 'edge') {
    const edge = model.edges.find((item) => item.id === selection.id)
    if (!edge) return null
    const left = fragranceById.get(edge.sourceId)
    const right = fragranceById.get(edge.targetId)
    if (!left || !right) return null
    const { forward, reverse } = edgeDirections(edge)

    return (
      <aside className="details-panel" aria-label="Map details">
        <button className="icon-button details-panel__close" type="button" onClick={onClose} aria-label="Close details">
          <X size={18} />
        </button>
        <p className="eyebrow">Relationship evidence</p>
        <h2>{left.name} <span>{forward && reverse ? '↔' : forward ? '→' : '←'}</span> {right.name}</h2>
        <div className="evidence-score">
          <strong>{edge.weight}</strong>
          <span>of 4 possible references across both sources</span>
        </div>
        <div className="evidence-list">
          {edge.evidence.map((evidence) => {
            const from = fragranceById.get(evidence.fromFragranceId)
            const to = fragranceById.get(evidence.toFragranceId)
            return (
              <div key={`${evidence.source}-${evidence.fromFragranceId}-${evidence.toFragranceId}`}>
                <span className={`source-dot source-dot--${evidence.source}`} />
                <div>
                  <b>{evidence.source === 'fragrantica' ? 'Fragrantica' : 'Parfumo'}</b>
                  <p>{from?.name} <ArrowRight size={12} /> {to?.name}</p>
                </div>
              </div>
            )
          })}
        </div>
        <p className="details-note">Each source contributes one point for each direction it lists.</p>
        <div className="relationship-list">
          {[left, right].map((node) => <button type="button" key={node.id} onClick={() => onSelect?.({ type: 'node', id: node.id })}>
            <span>{displayName(node)}</span><ArrowRight size={15} />
          </button>)}
        </div>
      </aside>
    )
  }

  const fragrance = fragranceById.get(selection.id)
  if (!fragrance) return null
  const neighborIds = directNeighborIds(fragrance.id, model.edges)
  const relationships = model.edges
    .filter((edge) => edge.sourceId === fragrance.id || edge.targetId === fragrance.id)
    .map((edge) => ({
      edge,
      fragrance: fragranceById.get(edge.sourceId === fragrance.id ? edge.targetId : edge.sourceId),
    }))
    .filter((item) => item.fragrance)
    .sort((a, b) => b.edge.weight - a.edge.weight)
  const shared = findSharedNeighbors(fragrance.id, model.nodes, model.edges)
  const fragranceId = fragrance.id
  const isOwned = fragrance.owned

  async function handleDelete() {
    if (!fragrance || deleting) return
    if (!window.confirm(`Permanently delete ${displayName(fragrance)}? Its captures and relationships will also be deleted.${fragrance.owned ? ' Related context fragrances left without relationships or captures will also be deleted.' : ''} This cannot be undone.`)) return
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteFragrance(fragranceId)
      onClose()
    } catch (caught) {
      setDeleteError(caught instanceof Error ? caught.message : 'Could not delete this fragrance. Please try again.')
    } finally {
      setDeleting(false)
    }
  }

  async function toggleOwned() {
    if (isOwned && !window.confirm('Remove this fragrance from your owned collection? Its relationship data will be kept as context.')) return
    await setOwned(fragranceId, !isOwned)
  }

  return (
    <aside className="details-panel" aria-label="Map details">
      <button className="icon-button details-panel__close" type="button" onClick={onClose} aria-label="Close details">
        <X size={18} />
      </button>
      <p className="eyebrow">{!isOwned ? 'Context fragrance' : readOnly ? 'In the sample collection' : 'In your collection'}</p>
      <h2>{fragrance.name}</h2>
      <p className="details-brand">{fragrance.brand}{fragrance.variant ? ` · ${fragrance.variant}` : ''}</p>
      <div className="cluster-chip">
        <span style={{ background: CLUSTER_COLORS[fragrance.cluster % CLUSTER_COLORS.length] }} />
        Similarity group {String(fragrance.cluster + 1).padStart(2, '0')}
      </div>

      {!readOnly && reviewState.mergeEvents.some((event) => !event.undoneAt && event.currentSurvivorId === fragrance.id) && <section className="detail-section">
        <h3>Previously merged names</h3>
        {reviewState.mergeEvents.filter((event) => !event.undoneAt && event.currentSurvivorId === fragrance.id).map((event) => {
          const aliases = reviewState.aliases.filter((alias) => alias.mergeEventId === event.id && alias.fragranceId === fragrance.id)
          return <div className="duplicate-card" key={event.id}><strong>{displayName(event.removed)}</strong>
            <button type="button" className="button button--quiet" onClick={() => onHistory(event.id)}>View merge history</button>
            {aliases.map((alias) => <button key={alias.id} type="button" className="button button--quiet" disabled={aliasBusy} onClick={async () => {
              setAliasBusy(true); setAliasError('')
              try { await forgetAlias(alias.id) } catch (error) { setAliasError(error instanceof Error ? error.message : 'Could not remove this recognized name.') }
              finally { setAliasBusy(false) }
            }}>Stop recognizing this name</button>)}
            {!aliases.length && <small>This previous name is no longer recognized automatically.</small>}
          </div>
        })}
        {aliasError && <p role="alert" className="form-error">{aliasError}</p>}
      </section>}
      {!readOnly && <div className="details-actions">
        <button className="button button--primary button--full" type="button" onClick={() => onCapture(fragrance.id)} disabled={!fragrance.owned || deleting}>
          <Plus size={16} /> Capture relationships
        </button>
        {!isOwned && <button className="button button--quiet button--full" type="button" onClick={toggleOwned} disabled={deleting}>Mark as owned</button>}
        <button className="button button--quiet button--full" type="button" onClick={() => onEdit(fragrance.id)} disabled={deleting}>
          <Pencil size={15} /> Edit fragrance
        </button>
      </div>}

      {(fragrance.sourceUrls.fragrantica || fragrance.sourceUrls.parfumo) && (
        <section className="detail-section">
          <h3>Source pages</h3>
          <div className="source-links">
            {(['fragrantica', 'parfumo'] as const).map((source) =>
              fragrance.sourceUrls[source] ? (
                <a key={source} href={fragrance.sourceUrls[source]} target="_blank" rel="noreferrer">
                  {source === 'fragrantica' ? 'Fragrantica' : 'Parfumo'} <ExternalLink size={13} />
                </a>
              ) : null,
            )}
          </div>
        </section>
      )}

      <section className="detail-section">
        <h3><Link2 size={15} /> Direct relationships <span>{neighborIds.size}</span></h3>
        {relationships.length ? (
          <div className="relationship-list">
            {relationships.map(({ edge, fragrance: related }) => (
              <button type="button" key={edge.id} onClick={() => onSelect?.({ type: 'edge', id: edge.id })}>
                <span>{related && displayName(related)}</span>
                <b>{edge.weight}/4</b>
              </button>
            ))}
          </div>
        ) : (
          <p className="empty-detail">No direct links in this view.{isOwned && !readOnly && ' Capture a similarity list to add connections.'}</p>
        )}
      </section>

      <section className="detail-section">
        <h3><Network size={15} /> Shared context</h3>
        {shared.length ? (
          <div className="shared-list">
            {shared.slice(0, 6).map((result) => (
              <button key={result.fragranceId} type="button" onClick={() => onSelect?.({ type: 'node', id: result.fragranceId })}>
                <b>{fragranceById.get(result.fragranceId)?.name}</b>
                <span>
                  via {result.sharedIds.slice(0, 3).map((id) => fragranceById.get(id)?.name).join(', ')}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="empty-detail">No shared connections with other owned fragrances yet.</p>
        )}
      </section>

      {!readOnly && <div className="detail-section details-actions">
        {isOwned && <button className="button button--quiet button--full" type="button" onClick={toggleOwned} disabled={deleting}>
          Remove from collection
        </button>}
        <button className="button text-danger" type="button" onClick={handleDelete} disabled={deleting}>
          <Trash2 size={15} /> {deleting ? 'Deleting…' : 'Delete fragrance'}
        </button>
        {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
      </div>}
    </aside>
  )
}
