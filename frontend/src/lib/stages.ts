// Colours for stages and statuses (§5.1). Order and probabilities come from /api/meta.
export type StageId = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost'
export type StatusId = 'lead' | 'qualified' | 'customer'
export type ActivityType = 'note' | 'call' | 'email' | 'stage_change' | 'status_change'

export interface Swatch {
  bg: string
  fg: string
}

// Colors are token references (tokens.css), so they follow the light/dark mode (§5.1).
const ON_FILL = 'var(--on-fill)'
const ON_FILL_STRONG = 'var(--on-fill-strong)'

export const STAGE_COLORS: Record<StageId, Swatch> = {
  new: { bg: 'var(--stage-new)', fg: ON_FILL },
  qualified: { bg: 'var(--stage-qualified)', fg: ON_FILL },
  proposal: { bg: 'var(--stage-proposal)', fg: ON_FILL },
  negotiation: { bg: 'var(--stage-negotiation)', fg: ON_FILL_STRONG },
  won: { bg: 'var(--stage-won)', fg: ON_FILL },
  lost: { bg: 'var(--stage-lost)', fg: 'var(--lost-text)' },
}

export const STATUS_COLORS: Record<StatusId, Swatch> = {
  lead: { bg: 'var(--info)', fg: ON_FILL_STRONG },
  qualified: { bg: 'var(--secondary)', fg: ON_FILL },
  customer: { bg: 'var(--primary)', fg: ON_FILL },
}

export const ACTIVITY_COLORS: Record<ActivityType, Swatch> = {
  note: { bg: 'var(--secondary)', fg: ON_FILL },
  call: { bg: 'var(--primary)', fg: ON_FILL },
  email: { bg: 'var(--info)', fg: ON_FILL_STRONG },
  stage_change: { bg: 'var(--stage-new)', fg: ON_FILL },
  status_change: { bg: 'var(--stage-new)', fg: ON_FILL },
}

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
  stage_change: 'Stage change',
  status_change: 'Status change',
}

export const STAGE_IDS: StageId[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']
export const OPEN_STAGE_IDS: StageId[] = ['new', 'qualified', 'proposal', 'negotiation']
export const isOpenStage = (s: StageId) => OPEN_STAGE_IDS.includes(s)

export const STAGE_LABELS: Record<StageId, string> = {
  new: 'New',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
}

export const STATUS_LABELS: Record<StatusId, string> = { lead: 'Lead', qualified: 'Qualified', customer: 'Customer' }
export const STATUS_IDS: StatusId[] = ['lead', 'qualified', 'customer']
