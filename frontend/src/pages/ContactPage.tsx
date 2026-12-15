import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { ApiError } from '../api/client'
import { useContact } from '../api/hooks'
import { AddedBy } from '../components/AddedBy'
import { StatusBadge } from '../components/Badge'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { TimelinePanel } from '../components/TimelinePanel'
import { DealsMiniTable } from '../components/RecordTables'
import { ErrorPanel, PageSkeleton } from '../components/Skeleton'
import { useDelete } from '../components/useDelete'
import { ContactFormDialog } from '../forms/ContactForm'
import { DealFormDialog } from '../forms/DealForm'
import { NotFound } from './NotFound'
import { useRecordId } from './useRecordId'

export function ContactPage() {
  const id = useRecordId()
  const navigate = useNavigate()
  const contact = useContact(id)
  const [dialog, setDialog] = useState<'edit' | 'deal' | null>(null)
  const del = useDelete('contacts', () => navigate('/contacts'))

  if (contact.isPending) return <PageSkeleton />
  if (contact.error instanceof ApiError && contact.error.status === 404) return <NotFound />
  if (contact.isError) return <ErrorPanel />
  const c = contact.data
  const close = (open: boolean) => !open && setDialog(null)

  return (
    <>
      <PageHeader
        title={c.name}
        crumb={{ to: '/contacts', label: 'Contacts' }}
        actions={
          <>
            <button type="button" className="btn ghost" onClick={() => setDialog('edit')}>
              <Pencil size={16} aria-hidden /> Edit
            </button>
            <button type="button" className="btn ghost" onClick={() => del.ask(c)}>
              <Trash2 size={16} aria-hidden /> Delete
            </button>
          </>
        }
      />
      <div className="detail">
        <div className="stack">
          <section className="panel" aria-labelledby="contact-details">
            <div className="panel-head">
              <h2 id="contact-details">Details</h2>
              <StatusBadge status={c.status} />
            </div>
            <dl className="fields">
              <dt>Organization</dt>
              <dd>
                {c.organization_id ? (
                  <Link to={`/organizations/${c.organization_id}`}>{c.organization_name}</Link>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Job title</dt>
              <dd>{c.job_title ?? '—'}</dd>
              <dt>Email</dt>
              <dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</dd>
              <dt>Phone</dt>
              <dd className="num">{c.phone ?? '—'}</dd>
            </dl>
            <AddedBy record={c} />
          </section>
          <section className="panel" aria-labelledby="contact-deals">
            <div className="panel-head">
              <h2 id="contact-deals">Deals</h2>
              <button type="button" className="btn small ghost" onClick={() => setDialog('deal')}>
                <Plus size={14} aria-hidden /> Add deal
              </button>
            </div>
            <DealsMiniTable deals={c.deals} empty={<EmptyState title="Not the main contact on any deal yet." />} />
          </section>
        </div>
        <TimelinePanel kind="contacts" id={c.id} canLog={true} />
      </div>
      <ContactFormDialog open={dialog === 'edit'} onOpenChange={close} contact={c} />
      <DealFormDialog
        open={dialog === 'deal'}
        onOpenChange={close}
        defaults={{ contact_id: c.id, organization_id: c.organization_id }}
      />
      {del.dialog}
    </>
  )
}
