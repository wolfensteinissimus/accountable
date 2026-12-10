import { useState } from 'react'
import { Link } from 'react-router'
import { useSetDone } from '../../api/hooks'
import type { Activity } from '../../api/types'
import { EmptyState } from '../../components/EmptyState'
import { daysBetween, formatShortDate } from '../../lib/format'
import { ACTIVITY_COLORS, ACTIVITY_LABELS } from '../../lib/stages'

type Kind = 'overdue' | 'today' | 'soon'

function when(a: Activity, today: string): { text: string; kind: Kind } {
  const d = daysBetween(today, a.follow_up_date!)
  if (d < 0) return { text: `${-d}d late`, kind: 'overdue' }
  if (d === 0) return { text: 'Today', kind: 'today' }
  if (d === 1) return { text: 'Tomorrow', kind: 'soon' }
  return { text: formatShortDate(a.follow_up_date!), kind: 'soon' }
}

const byDue = (a: Activity, b: Activity) =>
  a.follow_up_date!.localeCompare(b.follow_up_date!) || a.occurred_at.localeCompare(b.occurred_at) || a.id - b.id

/**
 * R65: overdue and coming up (today to 7 days ahead), soonest first. Each item shows its type,
 * description, links and due date, with a box to mark it done (R54). A follow-up ticked here
 * stays on the list, crossed out, until the page is left, so it can be unticked again.
 */
export function FollowUps({ overdue, upcoming, today }: { overdue: Activity[]; upcoming: Activity[]; today: string }) {
  const setDone = useSetDone()
  const [doneHere, setDoneHere] = useState<Map<number, Activity>>(new Map())

  const shown = new Set([...overdue, ...upcoming].map((a) => a.id))
  const kept = [...doneHere.values()].filter((a) => !shown.has(a.id))
  const groups: [string, Activity[]][] = [
    ['Overdue', [...overdue, ...kept.filter((a) => a.follow_up_date! < today)].sort(byDue)],
    ['Coming up', [...upcoming, ...kept.filter((a) => a.follow_up_date! >= today)].sort(byDue)],
  ]
  const openOverdue = overdue.filter((a) => !doneHere.has(a.id)).length
  const openUpcoming = upcoming.filter((a) => !doneHere.has(a.id)).length

  const toggle = (a: Activity, done: boolean) => {
    const mark = (on: boolean) =>
      setDoneHere((m) => {
        const next = new Map(m)
        if (on) next.set(a.id, a)
        else next.delete(a.id)
        return next
      })
    mark(done)
    setDone.mutate({ id: a.id, done }, { onError: () => mark(!done) })
  }

  return (
    <section className="panel" aria-labelledby="followups-title">
      <div className="panel-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 id="followups-title">Follow-ups</h2>
          {openOverdue > 0 && <span className="badge late">{openOverdue} overdue</span>}
          <span className="badge quiet">{openUpcoming} this week</span>
        </div>
      </div>
      {groups.every(([, items]) => items.length === 0) ? (
        <EmptyState title="Nothing to follow up this week.">
          Log an activity with a follow-up date and it shows here.
        </EmptyState>
      ) : (
        <div className="follow-cards">
          {groups.map(([label, items]) =>
            items.length ? (
              <div key={label} className="follow-group" role="group" aria-label={label}>
                <h3 className="muted small follow-group-title">{label}</h3>
                {items.map((a) => {
                  const w = when(a, today)
                  const done = doneHere.has(a.id)
                  return (
                    <div key={a.id} className={`follow-card ${w.kind}${done ? ' done' : ''}`}>
                      <input
                        type="checkbox"
                        className="check"
                        checked={done}
                        onChange={(e) => toggle(a, e.target.checked)}
                        aria-label={`${done ? 'Mark not done' : 'Mark done'}: ${a.description}`}
                      />
                      <div style={{ flex: 1 }}>
                        <div className="follow-type small">
                          <span className="dot" style={{ background: ACTIVITY_COLORS[a.type].bg }} aria-hidden />
                          {ACTIVITY_LABELS[a.type]}
                        </div>
                        <div className={done ? 'done-text' : undefined}>{a.description}</div>
                        <div className="muted small">
                          {a.deal_id && <Link to={`/deals/${a.deal_id}`}>{a.deal_name}</Link>}
                          {a.deal_id && a.contact_id && ' · '}
                          {a.contact_id && <Link to={`/contacts/${a.contact_id}`}>{a.contact_name}</Link>}
                        </div>
                      </div>
                      <div className="follow-when-col">
                        <span className={`small follow-when ${w.kind}`}>{w.text}</span>
                        {w.kind === 'overdue' && (
                          <span className="small mono muted">{formatShortDate(a.follow_up_date!)}</span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : null,
          )}
        </div>
      )}
    </section>
  )
}
