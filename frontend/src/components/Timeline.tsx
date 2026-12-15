import { useState } from 'react'
import { Link } from 'react-router'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { ArrowRightLeft, BadgeCheck, Mail, MoreHorizontal, Phone, StickyNote } from 'lucide-react'
import { api } from '../api/client'
import { useChange, useSetDone } from '../api/hooks'
import type { Activity } from '../api/types'
import { formatDate, formatShortDate, formatTime, isoDate } from '../lib/format'
import { ACTIVITY_COLORS, ACTIVITY_LABELS } from '../lib/stages'
import { ActivityFormDialog } from './ActivityForm'
import { byLine } from './AddedBy'
import { ConfirmDialog } from './ConfirmDialog'
import { EmptyState } from './EmptyState'

const ICONS = { note: StickyNote, call: Phone, email: Mail, stage_change: ArrowRightLeft, status_change: BadgeCheck }
const TYPE_LABEL = ACTIVITY_LABELS

interface Props {
  entries: Activity[]
  /** Which links to show on each entry: a contact's page needn't link back to the contact. */
  show: { contact?: boolean; deal?: boolean }
  onLog?: () => void
  today?: string
}

/** Newest first, as the server sends it (R52). Notes, calls and emails can be edited, deleted
 * and, when they have a follow-up, marked done; system entries are quieter and fixed (R53, R54). */
export function Timeline({ entries, show, onLog, today = isoDate() }: Props) {
  const [editing, setEditing] = useState<Activity | null>(null)
  const [deleting, setDeleting] = useState<Activity | null>(null)
  const setDone = useSetDone()
  // The box ticks at once; if the save fails it goes back (and a toast says so).
  const [ticked, setTicked] = useState<Record<number, boolean>>({})
  const toggle = (id: number, done: boolean) => {
    setTicked((t) => ({ ...t, [id]: done }))
    setDone.mutate(
      { id, done },
      {
        onError: () =>
          setTicked((t) => {
            const rest = { ...t }
            delete rest[id]
            return rest
          }),
      },
    )
  }
  const remove = useChange((id: number) => api.del(`/activities/${id}`), {
    what: 'activity',
    success: 'Activity deleted',
  })

  if (!entries.length)
    return (
      <EmptyState title="No activities yet.">
        {onLog && (
          <button type="button" className="link-btn" onClick={onLog}>
            Log the first one.
          </button>
        )}
      </EmptyState>
    )

  return (
    <>
      <ol className="timeline" aria-label="Timeline">
        {entries.map((a) => (
          <TimelineEntry
            key={a.id}
            entry={a}
            show={show}
            today={today}
            done={ticked[a.id] ?? a.done}
            onToggle={(done) => toggle(a.id, done)}
            onEdit={() => setEditing(a)}
            onDelete={() => setDeleting(a)}
          />
        ))}
      </ol>
      <ActivityFormDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} activity={editing} link={{}} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        name={deleting ? `this ${TYPE_LABEL[deleting.type].toLowerCase()}` : ''}
        effect={deleting ? `“${deleting.description}” will be removed from every timeline it appears on.` : ''}
        busy={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </>
  )
}

interface EntryProps {
  entry: Activity
  show: Props['show']
  today: string
  done: boolean
  onToggle: (done: boolean) => void
  onEdit: () => void
  onDelete: () => void
}

function TimelineEntry({ entry: a, show, today, done, onToggle, onEdit, onDelete }: EntryProps) {
  const Icon = ICONS[a.type]
  const color = ACTIVITY_COLORS[a.type]
  return (
    <li className={a.system ? 'system' : undefined}>
      <span className="icon" style={{ background: color.bg, color: color.fg }} aria-hidden>
        <Icon size={a.system ? 12 : 15} />
      </span>
      <div className="body">
        <p className="text">{a.description}</p>
        <EntryMeta entry={a} show={show} />
        {a.follow_up_date && (
          <FollowUp
            date={a.follow_up_date}
            done={done}
            overdue={!done && a.follow_up_date < today}
            onToggle={onToggle}
          />
        )}
      </div>
      {!a.system && <EntryMenu description={a.description} onEdit={onEdit} onDelete={onDelete} />}
    </li>
  )
}

function EntryMeta({ entry: a, show }: { entry: Activity; show: Props['show'] }) {
  return (
    <div className="meta">
      <span className="sr-only">{TYPE_LABEL[a.type]}, </span>
      <span className="mono">
        {formatDate(a.occurred_at)} · {formatTime(a.occurred_at)}
      </span>
      {show.deal && a.deal_id && (
        <>
          {' · '}
          <Link to={`/deals/${a.deal_id}`}>{a.deal_name}</Link>
        </>
      )}
      {show.contact && a.contact_id && (
        <>
          {' · '}
          <Link to={`/contacts/${a.contact_id}`}>{a.contact_name}</Link>
        </>
      )}
      {' · '}
      <span>{byLine(a.created_by)}</span>
    </div>
  )
}

interface FollowUpProps {
  date: string
  done: boolean
  overdue: boolean
  onToggle: (done: boolean) => void
}

function FollowUp({ date, done, overdue, onToggle }: FollowUpProps) {
  return (
    <label className={`follow-up${overdue ? ' overdue' : ''}`}>
      <input
        type="checkbox"
        className="check"
        checked={done}
        onChange={(e) => onToggle(e.target.checked)}
        aria-label={`Done: follow up ${formatShortDate(date)}`}
      />
      <span className={done ? 'done-text' : undefined}>Follow up {formatShortDate(date)}</span>
      {overdue && <span>· Overdue</span>}
      {done && <span className="muted">· Done</span>}
    </label>
  )
}

function EntryMenu({
  description,
  onEdit,
  onDelete,
}: {
  description: string
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <button type="button" className="icon-btn" aria-label={`Actions for ${description}`}>
          <MoreHorizontal size={16} />
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="menu" align="end" sideOffset={4}>
          <Menu.Item className="menu-item" onSelect={onEdit}>
            Edit
          </Menu.Item>
          <Menu.Item className="menu-item danger" onSelect={onDelete}>
            Delete
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
