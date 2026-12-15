import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import * as Popover from '@radix-ui/react-popover'
import { Command } from 'cmdk'
import { Search as SearchIcon } from 'lucide-react'
import { StageBadge } from './Badge'
import { useSearch, type SearchAnswer } from '../api/search'
import './Search.css'

export const SEARCH_ERROR = "Couldn't search. Check your connection and try again."

type Kind = 'organizations' | 'contacts' | 'deals'
const HEADINGS: Record<Kind, string> = { organizations: 'Organizations', contacts: 'Contacts', deals: 'Deals' }

interface Row {
  value: string
  path: string
  name: string
  hint: string | null
  stage?: React.ReactNode
}

interface Group {
  kind: Kind
  rows: Row[]
  more: boolean
}

/** The answer as rows per group, in the order the spec gives (R92). Empty groups are left out. */
function groupsOf(answer: SearchAnswer) {
  const { organizations, contacts, deals } = answer.results
  const groups: Group[] = [
    {
      kind: 'organizations',
      more: organizations.more,
      rows: organizations.items.map((o) => ({
        value: `organization-${o.id}`,
        path: `/organizations/${o.id}`,
        name: o.name,
        hint: o.industry,
      })),
    },
    {
      kind: 'contacts',
      more: contacts.more,
      rows: contacts.items.map((c) => ({
        value: `contact-${c.id}`,
        path: `/contacts/${c.id}`,
        name: c.name,
        hint: c.organization_name,
      })),
    },
    {
      kind: 'deals',
      more: deals.more,
      rows: deals.items.map((d) => ({
        value: `deal-${d.id}`,
        path: `/deals/${d.id}`,
        name: d.name,
        hint: d.organization_name,
        stage: <StageBadge stage={d.stage} />,
      })),
    },
  ]
  return groups.filter((g) => g.rows.length > 0)
}

const countOf = (n: number) => `${n} ${n === 1 ? 'result' : 'results'}`

function messageFor(answer: SearchAnswer | undefined, isError: boolean, count: number): string | null {
  if (isError) return SEARCH_ERROR
  if (answer && count === 0) return `Nothing found for “${answer.text}”.`
  return null
}

/** The groups under their headings, each with "See all in …" when it has more (R92, R93). */
function ResultGroups({ groups, text, go }: { groups: Group[]; text: string; go: (path: string) => void }) {
  return groups.map((g) => (
    <Command.Group key={g.kind} heading={HEADINGS[g.kind]}>
      {g.rows.map((r) => (
        <Command.Item key={r.value} value={r.value} data-search-value={r.value} onSelect={() => go(r.path)}>
          <span className="topsearch-name">{r.name}</span>
          {r.hint && <span className="topsearch-hint">{r.hint}</span>}
          {r.stage}
        </Command.Item>
      ))}
      {g.more && (
        <Command.Item
          value={`all-${g.kind}`}
          data-search-value={`all-${g.kind}`}
          className="topsearch-all"
          onSelect={() => go(`/${g.kind}?q=${encodeURIComponent(text)}`)}
        >
          See all in {HEADINGS[g.kind]}
        </Command.Item>
      )}
    </Command.Group>
  ))
}

/**
 * cmdk always marks its input as expanded, and only points it at the highlighted result once
 * the arrows have moved; the combobox pattern wants both right from the start. The popover
 * mounts its content a moment after it opens, so this runs after each render and again when
 * the list arrives.
 */
function useComboboxAria(show: boolean, selected: string) {
  const inputRef = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement | null>(null)
  const state = useRef({ show, selected })
  const sync = useCallback(() => {
    const input = inputRef.current
    if (!input) return
    input.setAttribute('aria-expanded', String(state.current.show))
    const value = state.current.selected
    const active = state.current.show ? list.current?.querySelector(`[data-search-value="${value}"]`) : null
    if (active?.id) input.setAttribute('aria-activedescendant', active.id)
    else input.removeAttribute('aria-activedescendant')
  }, [])
  useLayoutEffect(() => {
    state.current = { show, selected }
    sync()
  })
  const listRef = useCallback(
    (el: HTMLDivElement | null) => {
      list.current = el
      sync()
    },
    [sync],
  )
  return { inputRef, listRef }
}

/**
 * The search box in the top bar (search.md, R90–R95, §5.5): results as you type, grouped,
 * the first one highlighted so Enter opens the best match. cmdk does the ARIA combobox and
 * the arrow keys; the server does the matching, so cmdk's own filtering is off.
 */
export function Search() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  // The highlighted result, remembered with the answer it belongs to: a new answer starts at its first result.
  const [pick, setPick] = useState<{ answer: SearchAnswer; value: string } | null>(null)
  const anchorRef = useRef<HTMLDivElement>(null)
  const { answer, isError } = useSearch(text)

  const groups = answer ? groupsOf(answer) : []
  const count = groups.reduce((n, g) => n + g.rows.length, 0)
  const first = groups[0]?.rows[0]?.value ?? ''
  const selected = pick && pick.answer === answer ? pick.value : first
  const show = open && text.trim().length >= 2 && (isError || answer !== undefined)

  const { inputRef, listRef } = useComboboxAria(show, selected)

  const go = (path: string) => {
    setText('')
    setOpen(false)
    navigate(path)
  }

  const message = messageFor(answer, isError, count)
  const announcement = show ? (message ?? countOf(count)) : ''

  return (
    <Command
      className="topsearch"
      label="Search Accountable"
      shouldFilter={false}
      value={selected}
      onValueChange={(value) => answer && setPick({ answer, value })}
    >
      <Popover.Root open={show} onOpenChange={setOpen}>
        <Popover.Anchor asChild>
          <div className="topsearch-box" ref={anchorRef}>
            <SearchIcon size={16} aria-hidden className="topsearch-icon" />
            <Command.Input
              ref={inputRef}
              value={text}
              onValueChange={(value) => {
                setText(value)
                setOpen(true)
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' && !show) setOpen(true)
              }}
              placeholder="Search organizations, contacts and deals"
            />
          </div>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content
            className="topsearch-results"
            role="presentation"
            align="start"
            sideOffset={6}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={(e) => {
              // Clicking back in the box keeps the results open.
              if (anchorRef.current?.contains(e.target as Node)) e.preventDefault()
            }}
          >
            <Command.List ref={listRef} label="Search results">
              {message ? (
                <div className="topsearch-message">{message}</div>
              ) : (
                <ResultGroups groups={groups} text={answer?.text ?? ''} go={go} />
              )}
            </Command.List>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <div role="status" className="sr-only">
        {announcement}
      </div>
    </Command>
  )
}
