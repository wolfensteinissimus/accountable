import type { ActivityType, StageId, StatusId } from '../lib/stages'

export interface Organization {
  id: number
  name: string
  website: string | null
  industry: string | null
  notes: string | null
  contact_count?: number
  deal_count?: number
  open_value?: number
  created_at: string
  updated_at: string
  /** Who added it and who last changed it, as names ready to show: "Sample data" when nobody did (R88). */
  created_by: string
  updated_by: string
}

export interface OrganizationDetail extends Organization {
  contacts: Contact[]
  deals: Deal[]
}

export interface Contact {
  id: number
  name: string
  email: string | null
  phone: string | null
  job_title: string | null
  organization_id: number | null
  organization_name: string | null
  status: StatusId
  created_at: string
  updated_at: string
  /** Who added it and who last changed it, as names ready to show: "Sample data" when nobody did (R88). */
  created_by: string
  updated_by: string
}

export interface ContactDetail extends Contact {
  deals: Deal[]
}

export interface Deal {
  id: number
  name: string
  organization_id: number | null
  organization_name: string | null
  contact_id: number | null
  contact_name: string | null
  stage: StageId
  value: number
  probability: number
  expected_value: number
  close_date: string | null
  position: number
  is_late: boolean
  created_at: string
  updated_at: string
  /** Who added it and who last changed it, as names ready to show: "Sample data" when nobody did (R88). */
  created_by: string
  updated_by: string
}

export interface Activity {
  id: number
  type: ActivityType
  description: string
  occurred_at: string
  contact_id: number | null
  contact_name: string | null
  deal_id: number | null
  deal_name: string | null
  follow_up_date: string | null
  done: boolean
  system: boolean
  /** Who added it and who last changed it, as names ready to show: "Sample data" when nobody did (R88). */
  created_by: string
  updated_by: string
}

export type StatusCounts = Record<StatusId, number>

export interface OrganizationImpact {
  contacts: number
  deals: number
}
export interface ContactImpact {
  activities_deleted: number
  activities_kept: number
  deals_unlinked: number
}
export interface DealImpact {
  activities: number
}

export interface Meta {
  stages: { id: StageId; label: string; probability: number; open: boolean; order: number }[]
  statuses: { id: StatusId; label: string }[]
  activity_types: { id: 'note' | 'call' | 'email'; label: string }[]
}

export interface DashboardData {
  today: string
  kpis: {
    open_value: number
    open_count: number
    expected_revenue: number
    won_this_month: number
    won_last_month: number
    won_this_month_count: number
    win_rate: number | null
    won_12m_count: number
    lost_12m_count: number
    late_count: number
  }
  monthly: { month: string; revenue_won: number; won_count: number; lost_count: number }[]
  funnel: { stage: StageId; value: number; count: number }[]
  stages: {
    stage: StageId
    count: number
    value: number
    expected: number | null
    late: number
    top: { id: number; name: string; value: number; is_late: boolean }[]
  }[]
  overdue: Activity[]
  upcoming: Activity[]
  recent: Activity[]
}
