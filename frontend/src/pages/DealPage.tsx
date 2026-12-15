import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Pencil, Trash2 } from 'lucide-react'
import { api, ApiError } from '../api/client'
import { useChange, useDeal } from '../api/hooks'
import type { Deal } from '../api/types'
import { AddedBy } from '../components/AddedBy'
import { StageBadge } from '../components/Badge'
import { CloseDate } from '../components/LateMarker'
import { Money } from '../components/Money'
import { PageHeader } from '../components/PageHeader'
import { TimelinePanel } from '../components/TimelinePanel'
import { ErrorPanel, PageSkeleton } from '../components/Skeleton'
import { useDelete } from '../components/useDelete'
import { DealFormDialog } from '../forms/DealForm'
import { formatPercent } from '../lib/format'
import { STAGE_IDS, STAGE_LABELS, type StageId } from '../lib/stages'
import { NotFound } from './NotFound'
import { useRecordId } from './useRecordId'

export function DealPage() {
  const id = useRecordId()
  const navigate = useNavigate()
  const deal = useDeal(id)
  const [editing, setEditing] = useState(false)
  const del = useDelete('deals', () => navigate('/deals'))
  // R31: the same backend rule as the board and the edit form.
  const move = useChange(
    ({ d, stage }: { d: Deal; stage: StageId }) =>
      api.put<Deal>(`/deals/${d.id}`, {
        name: d.name,
        organization_id: d.organization_id,
        contact_id: d.contact_id,
        stage,
        value: d.value,
        probability: d.probability,
        close_date: d.close_date,
      }),
    { what: 'deal', success: 'Stage changed' },
  )

  if (deal.isPending) return <PageSkeleton />
  if (deal.error instanceof ApiError && deal.error.status === 404) return <NotFound />
  if (deal.isError) return <ErrorPanel />
  const d = deal.data

  return (
    <>
      <PageHeader
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            {d.name} <StageBadge stage={d.stage} />
            <Money value={d.value} className="muted" />
          </span>
        }
        crumb={{ to: '/deals', label: 'Deals' }}
        actions={
          <>
            <button type="button" className="btn ghost" onClick={() => setEditing(true)}>
              <Pencil size={16} aria-hidden /> Edit
            </button>
            <button type="button" className="btn ghost" onClick={() => del.ask(d)}>
              <Trash2 size={16} aria-hidden /> Delete
            </button>
          </>
        }
      />
      <div className="detail">
        <section className="panel" aria-labelledby="deal-details">
          <div className="panel-head">
            <h2 id="deal-details">Details</h2>
            <label className="field" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <span>Stage</span>
              <select
                value={d.stage}
                disabled={move.isPending}
                onChange={(e) => move.mutate({ d, stage: e.target.value as StageId })}
                className="stage-select"
              >
                {STAGE_IDS.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <dl className="fields">
            <dt>Organization</dt>
            <dd>
              {d.organization_id ? <Link to={`/organizations/${d.organization_id}`}>{d.organization_name}</Link> : '—'}
            </dd>
            <dt>Main contact</dt>
            <dd>{d.contact_id ? <Link to={`/contacts/${d.contact_id}`}>{d.contact_name}</Link> : '—'}</dd>
            <dt>Value</dt>
            <dd>
              <Money value={d.value} />
            </dd>
            <dt>Probability</dt>
            <dd className="num">{formatPercent(d.probability)}</dd>
            <dt>Expected revenue</dt>
            <dd>
              <Money value={d.expected_value} />
            </dd>
            <dt>{d.stage === 'won' || d.stage === 'lost' ? 'Close date' : 'Expected close'}</dt>
            <dd>
              <CloseDate date={d.close_date} late={d.is_late} />
            </dd>
          </dl>
          <AddedBy record={d} />
        </section>
        <TimelinePanel kind="deals" id={d.id} canLog={true} />
      </div>
      <DealFormDialog open={editing} onOpenChange={setEditing} deal={d} />
      {del.dialog}
    </>
  )
}
