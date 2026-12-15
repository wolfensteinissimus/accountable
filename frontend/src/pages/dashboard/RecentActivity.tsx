import { Link } from 'react-router'
import type { Activity } from '../../api/types'
import { byLine } from '../../components/AddedBy'
import { EmptyState } from '../../components/EmptyState'
import { formatShortDate, formatTime } from '../../lib/format'
import { ACTIVITY_COLORS } from '../../lib/stages'

/** R66: the 10 latest timeline entries of any kind, linked to their records, with who added each (R89). */
export function RecentActivity({ entries }: { entries: Activity[] }) {
  return (
    <section className="panel" aria-labelledby="recent-title">
      <div className="panel-head">
        <h2 id="recent-title">Recent activity</h2>
      </div>
      {entries.length === 0 ? (
        <EmptyState title="No activity yet." />
      ) : (
        <ul className="recent">
          {entries.map((a) => (
            <li key={a.id}>
              <span
                className="dot"
                style={{ background: ACTIVITY_COLORS[a.type].bg, borderRadius: '50%' }}
                aria-hidden
              />
              <span className="mono small muted recent-time">
                {formatShortDate(a.occurred_at)} {formatTime(a.occurred_at)}
              </span>
              <span className={`recent-text${a.system ? ' muted' : ''}`}>{a.description}</span>
              <span className="small recent-links">
                {a.deal_id && <Link to={`/deals/${a.deal_id}`}>{a.deal_name}</Link>}
                {a.deal_id && a.contact_id && ' · '}
                {a.contact_id && <Link to={`/contacts/${a.contact_id}`}>{a.contact_name}</Link>}
                {(a.deal_id || a.contact_id) && ' · '}
                <span className="muted">{byLine(a.created_by)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
