import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from './client'
import type { StageId } from '../lib/stages'

/** The top bar's search (search.md §4): up to 5 matches per group, and whether there are more. */
export interface SearchGroup<T> {
  items: T[]
  more: boolean
}
export interface OrganizationHit {
  id: number
  name: string
  industry: string | null
}
export interface ContactHit {
  id: number
  name: string
  organization_name: string | null
}
export interface DealHit {
  id: number
  name: string
  organization_name: string | null
  stage: StageId
}
export interface SearchResults {
  organizations: SearchGroup<OrganizationHit>
  contacts: SearchGroup<ContactHit>
  deals: SearchGroup<DealHit>
}

/** An answer, with the text it answers (which may lag the text in the box). */
export interface SearchAnswer {
  text: string
  results: SearchResults
}

export const SEARCH_PAUSE_MS = 200
export const SEARCH_MIN_LENGTH = 2

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

/**
 * Results for the text in the search box (R92, §5.5). Waits for a 200 ms pause and sends
 * nothing under 2 characters after trimming. Each text is its own query, so an answer only
 * ever shows for the text it was asked for: a late answer to older text lands in its own
 * cache entry and never replaces a newer one. While the next answer is on its way the last
 * one stays on screen, labelled with the text it answers.
 */
export function useSearch(text: string): { answer: SearchAnswer | undefined; isError: boolean } {
  const trimmed = text.trim()
  const settled = useDebounced(trimmed, SEARCH_PAUSE_MS)
  const active = trimmed.length >= SEARCH_MIN_LENGTH && settled.length >= SEARCH_MIN_LENGTH
  const query = useQuery({
    queryKey: ['search', settled],
    queryFn: async (): Promise<SearchAnswer> => ({
      text: settled,
      results: await api.get<SearchResults>(`/search?q=${encodeURIComponent(settled)}`),
    }),
    enabled: active,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    // Typing again is the retry.
    retry: false,
  })
  if (!active) return { answer: undefined, isError: false }
  return { answer: query.isError ? undefined : query.data, isError: query.isError }
}
