import { parseISO } from 'date-fns'
import { formatDate } from '../lib/format'
import './AddedBy.css'

/** What the API sends in place of a name for records nobody added: the sample data (R88). */
export const SAMPLE_DATA = 'Sample data'

interface Stamped {
  created_by: string
  updated_by: string
  created_at: string
  updated_at: string
}

/** Changed by a person after it was added: a later `updated_at`, or someone other than the adder (a
 * fixed clock, as in the end-to-end tests, can give an edit the same time as the add). Never when
 * nobody is recorded as changing it. */
export function changedSinceAdded(r: Stamped): boolean {
  if (r.updated_by === SAMPLE_DATA) return false
  return r.updated_by !== r.created_by || parseISO(r.updated_at).getTime() > parseISO(r.created_at).getTime()
}

/** "by Priya Shah" for a timeline entry or a recent activity; just "Sample data" for sample entries. */
export function byLine(name: string): string {
  return name === SAMPLE_DATA ? SAMPLE_DATA : `by ${name}`
}

/** R89: who added a record and, once someone has changed it, who changed it last. Quiet, small and muted. */
export function AddedBy({ record }: { record: Stamped }) {
  const sample = record.created_by === SAMPLE_DATA
  return (
    <div className="added-by">
      <p>
        {sample ? SAMPLE_DATA : `Added by ${record.created_by}`},{' '}
        <span className="mono">{formatDate(record.created_at)}</span>
      </p>
      {changedSinceAdded(record) && (
        <p>
          Last changed by {record.updated_by}, <span className="mono">{formatDate(record.updated_at)}</span>
        </p>
      )}
    </div>
  )
}
