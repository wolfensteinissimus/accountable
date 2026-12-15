import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { ApiError } from '../api/client'
import { useOrganization } from '../api/hooks'
import { AddedBy } from '../components/AddedBy'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { TimelinePanel } from '../components/TimelinePanel'
import { ContactsMiniTable, DealsMiniTable } from '../components/RecordTables'
import { ErrorPanel, PageSkeleton } from '../components/Skeleton'
import { useDelete } from '../components/useDelete'
import { ContactFormDialog } from '../forms/ContactForm'
import { DealFormDialog } from '../forms/DealForm'
import { OrganizationFormDialog } from '../forms/OrganizationForm'
import { NotFound } from './NotFound'
import { useRecordId } from './useRecordId'

export function OrganizationPage() {
  const id = useRecordId()
  const navigate = useNavigate()
  const org = useOrganization(id)
  const [dialog, setDialog] = useState<'edit' | 'contact' | 'deal' | null>(null)
  const del = useDelete('organizations', () => navigate('/organizations'))

  if (org.isPending) return <PageSkeleton />
  if (org.error instanceof ApiError && org.error.status === 404) return <NotFound />
  if (org.isError) return <ErrorPanel />
  const o = org.data
  const close = (open: boolean) => !open && setDialog(null)

  return (
    <>
      <PageHeader
        title={o.name}
        crumb={{ to: '/organizations', label: 'Organizations' }}
        actions={
          <>
            <button type="button" className="btn ghost" onClick={() => setDialog('edit')}>
              <Pencil size={16} aria-hidden /> Edit
            </button>
            <button type="button" className="btn ghost" onClick={() => del.ask(o)}>
              <Trash2 size={16} aria-hidden /> Delete
            </button>
          </>
        }
      />
      <div className="detail">
        <div className="stack">
          <section className="panel" aria-labelledby="org-details">
            <div className="panel-head">
              <h2 id="org-details">Details</h2>
            </div>
            <dl className="fields">
              <dt>Industry</dt>
              <dd>{o.industry ?? '—'}</dd>
              <dt>Website</dt>
              <dd>
                {o.website ? (
                  <a href={o.website} target="_blank" rel="noreferrer">
                    {o.website.replace(/^https?:\/\/(www\.)?/, '')}
                  </a>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Notes</dt>
              <dd>{o.notes || '—'}</dd>
            </dl>
            <AddedBy record={o} />
          </section>
          <section className="panel" aria-labelledby="org-contacts">
            <div className="panel-head">
              <h2 id="org-contacts">Contacts</h2>
              <button type="button" className="btn small ghost" onClick={() => setDialog('contact')}>
                <Plus size={14} aria-hidden /> Add contact
              </button>
            </div>
            <ContactsMiniTable contacts={o.contacts} />
          </section>
          <section className="panel" aria-labelledby="org-deals">
            <div className="panel-head">
              <h2 id="org-deals">Deals</h2>
              <button type="button" className="btn small ghost" onClick={() => setDialog('deal')}>
                <Plus size={14} aria-hidden /> Add deal
              </button>
            </div>
            <DealsMiniTable deals={o.deals} empty={<EmptyState title="No deals with this organization yet." />} />
          </section>
        </div>
        <TimelinePanel kind="organizations" id={o.id} canLog={false} />
      </div>
      <OrganizationFormDialog open={dialog === 'edit'} onOpenChange={close} organization={o} />
      <ContactFormDialog open={dialog === 'contact'} onOpenChange={close} defaults={{ organization_id: o.id }} />
      <DealFormDialog open={dialog === 'deal'} onOpenChange={close} defaults={{ organization_id: o.id }} />
      {del.dialog}
    </>
  )
}
