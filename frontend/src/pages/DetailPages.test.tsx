import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import type { Activity, ContactDetail, OrganizationDetail } from '../api/types'
import { contact, deal, meta, org } from '../test/fixtures'
import { mockApi, renderWithApp } from '../test/render'
import { ContactPage } from './ContactPage'
import { DealPage } from './DealPage'
import { OrganizationPage } from './OrganizationPage'

afterEach(() => vi.unstubAllGlobals())

const scanners = deal({
  id: 4,
  name: 'Warehouse scanners',
  organization_id: 1,
  organization_name: 'Northwind',
  contact_id: 7,
  contact_name: 'Priya Shah',
  stage: 'proposal',
  value: 48500,
  probability: 50,
  expected_value: 24250,
})
const priya: ContactDetail = {
  ...contact(7, 'Priya Shah', 1, 'Northwind'),
  email: 'priya@northwind.com',
  phone: '+1 555 0100',
  job_title: 'Buyer',
  status: 'customer',
  deals: [scanners],
}
const northwind: OrganizationDetail = {
  ...org(1, 'Northwind'),
  website: 'https://www.northwind.com',
  industry: 'Retail',
  notes: 'Prefers quarterly reviews.',
  contacts: [priya],
  deals: [scanners],
}
const entry: Activity = {
  id: 50,
  type: 'call',
  description: 'Pricing call with the buyer',
  occurred_at: '2026-06-01T10:00:00',
  contact_id: 7,
  contact_name: 'Priya Shah',
  deal_id: 4,
  deal_name: 'Warehouse scanners',
  follow_up_date: null,
  done: false,
  system: false,
  created_by: 'Tom Reed',
  updated_by: 'Tom Reed',
}

const common = { 'GET /meta': meta, 'GET /organizations': [org(1, 'Northwind')], 'GET /contacts': [priya] }

function renderAt(url: string, routes: Record<string, unknown>) {
  const fetch = mockApi({ ...common, ...routes })
  renderWithApp(
    <Routes>
      <Route path="/organizations" element={<p>Organizations list</p>} />
      <Route path="/organizations/:id" element={<OrganizationPage />} />
      <Route path="/contacts" element={<p>Contacts list</p>} />
      <Route path="/contacts/:id" element={<ContactPage />} />
      <Route path="/deals" element={<p>Deals list</p>} />
      <Route path="/deals/:id" element={<DealPage />} />
    </Routes>,
    url,
  )
  return fetch
}

const missing = () => new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 })
const broken = () => new Response('{}', { status: 500 })
const section = (name: string) => screen.getByRole('region', { name })

describe('Organization page', () => {
  const routes = { 'GET /organizations/1': northwind, 'GET /organizations/1/timeline': [entry] }

  it('shows the details, its contacts and deals, and the merged timeline (R52)', async () => {
    renderAt('/organizations/1', routes)
    expect(await screen.findByRole('heading', { name: 'Northwind', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Organizations' })).toHaveAttribute('href', '/organizations')
    expect(within(section('Details')).getByText('Retail')).toBeInTheDocument()
    expect(within(section('Details')).getByRole('link', { name: 'northwind.com' })).toBeInTheDocument()
    expect(within(section('Details')).getByText('Prefers quarterly reviews.')).toBeInTheDocument()
    expect(within(section('Contacts')).getByRole('link', { name: 'Priya Shah' })).toHaveAttribute('href', '/contacts/7')
    expect(within(section('Deals')).getByRole('link', { name: 'Warehouse scanners' })).toBeInTheDocument()
    expect(await screen.findByText('Pricing call with the buyer')).toBeInTheDocument()
    // An organization's timeline gathers activities; they're logged on contacts and deals.
    expect(within(section('Timeline')).queryByRole('button', { name: 'Log activity' })).toBeNull()
  })

  it('says who added it, and who changed it last once someone has (R89)', async () => {
    renderAt('/organizations/1', {
      ...routes,
      'GET /organizations/1': { ...northwind, updated_by: 'Tom Reed', updated_at: '2026-03-14T16:40:00' },
    })
    const details = await screen.findByRole('region', { name: 'Details' })
    expect(details).toHaveTextContent('Added by Alex Rivera, 1 Jan 2026')
    expect(details).toHaveTextContent('Last changed by Tom Reed, 14 Mar 2026')
    expect(await within(section('Timeline')).findByText('by Tom Reed')).toBeInTheDocument()
  })

  it('adds a contact or a deal for this organization', async () => {
    renderAt('/organizations/1', routes)
    await userEvent.click(await screen.findByRole('button', { name: 'Add contact' }))
    expect(screen.getByRole('dialog', { name: 'Add contact' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Northwind')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(screen.getByRole('dialog', { name: 'Add deal' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('dialog', { name: 'Edit organization' })).toBeInTheDocument()
  })

  it('goes back to the list after a delete', async () => {
    renderAt('/organizations/1', {
      ...routes,
      'GET /organizations/1/delete-impact': { contacts: 0, deals: 0 },
      'DELETE /organizations/1': new Response(null, { status: 204 }),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('It has no contacts or deals. This cannot be undone.')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Organizations list')).toBeInTheDocument()
  })

  it('shows empty sections and dashes for an organization with nothing yet', async () => {
    renderAt('/organizations/1', {
      'GET /organizations/1': { ...org(1, 'Northwind'), contacts: [], deals: [] },
      'GET /organizations/1/timeline': [],
    })
    expect(await screen.findByText('No contacts at this organization yet.')).toBeInTheDocument()
    expect(screen.getByText('No deals with this organization yet.')).toBeInTheDocument()
    expect(await screen.findByText('No activities yet.')).toBeInTheDocument()
    expect(within(section('Details')).getAllByText('—')).toHaveLength(3)
  })

  it('says when the organization does not exist', async () => {
    renderAt('/organizations/1', { 'GET /organizations/1': missing })
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('says when the page cannot be loaded', async () => {
    renderAt('/organizations/1', { 'GET /organizations/1': broken })
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.')
  })
})

describe('Contact page', () => {
  const routes = { 'GET /contacts/7': priya, 'GET /contacts/7/timeline': [entry] }

  it('shows the details with the organization link, their deals and timeline', async () => {
    renderAt('/contacts/7', routes)
    expect(await screen.findByRole('heading', { name: 'Priya Shah', level: 1 })).toBeInTheDocument()
    const details = section('Details')
    expect(within(details).getByText('Customer')).toBeInTheDocument()
    expect(within(details).getByRole('link', { name: 'Northwind' })).toHaveAttribute('href', '/organizations/1')
    expect(within(details).getByRole('link', { name: 'priya@northwind.com' })).toHaveAttribute(
      'href',
      'mailto:priya@northwind.com',
    )
    expect(within(details).getByText('+1 555 0100')).toBeInTheDocument()
    expect(within(section('Deals')).getByText('$48,500 USD')).toBeInTheDocument()
    expect(await screen.findByText('Pricing call with the buyer')).toBeInTheDocument()
  })

  it('says who added it, and no change line when nobody has changed it (R89)', async () => {
    renderAt('/contacts/7', routes)
    const details = await screen.findByRole('region', { name: 'Details' })
    expect(details).toHaveTextContent('Added by Alex Rivera, 1 Jan 2026')
    expect(details).not.toHaveTextContent('Last changed')
  })

  it('logs an activity on the contact only (R50, R51)', async () => {
    const fetch = renderAt('/contacts/7', {
      ...routes,
      'POST /activities': (init: RequestInit | undefined) => ({ id: 51, ...JSON.parse(String(init?.body)) }),
    })
    await screen.findByText('Pricing call with the buyer')
    await userEvent.click(within(section('Timeline')).getByRole('button', { name: 'Log activity' }))
    await userEvent.type(screen.getByLabelText(/What happened/), 'Sent the price list')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Log activity' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const post = fetch.mock.calls.find(([, init]) => init?.method === 'POST')
    const body = JSON.parse(String(post?.[1]?.body))
    expect(body).toMatchObject({ description: 'Sent the price list', contact_id: 7 })
    expect(body.deal_id).toBeUndefined()
  })

  it('adds a deal with this contact, and edits the contact', async () => {
    renderAt('/contacts/7', routes)
    await userEvent.click(await screen.findByRole('button', { name: 'Add deal' }))
    expect(screen.getByRole('combobox', { name: 'Main contact' })).toHaveTextContent('Priya Shah')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText(/Name/)).toHaveValue('Priya Shah')
  })

  it('goes back to the list after a delete', async () => {
    renderAt('/contacts/7', {
      ...routes,
      'GET /contacts/7/delete-impact': { activities_deleted: 0, activities_kept: 0, deals_unlinked: 2 },
      'DELETE /contacts/7': new Response(null, { status: 204 }),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('They have no activities of their own.')
    expect(dialog).toHaveTextContent("The 2 deals where they're the main contact will be kept")
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Contacts list')).toBeInTheDocument()
  })

  it('shows dashes and an empty deals section for a contact with little known', async () => {
    renderAt('/contacts/7', {
      'GET /contacts/7': { ...contact(7, 'Max Kim', null), deals: [] },
      'GET /contacts/7/timeline': [],
    })
    expect(await screen.findByText('Not the main contact on any deal yet.')).toBeInTheDocument()
    expect(within(section('Details')).getAllByText('—')).toHaveLength(4)
    await userEvent.click(await screen.findByRole('button', { name: 'Log the first one.' }))
    expect(screen.getByRole('dialog', { name: 'Log activity' })).toBeInTheDocument()
  })

  it('says when the contact does not exist', async () => {
    renderAt('/contacts/7', { 'GET /contacts/7': missing })
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('says when the page cannot be loaded', async () => {
    renderAt('/contacts/7', { 'GET /contacts/7': broken })
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.')
  })
})

describe('Deal page', () => {
  const routes = { 'GET /deals/4': scanners, 'GET /deals/4/timeline': [entry] }

  it('shows the details, expected revenue and timeline', async () => {
    renderAt('/deals/4', routes)
    expect(await screen.findByRole('heading', { name: /Warehouse scanners/, level: 1 })).toBeInTheDocument()
    const details = section('Details')
    expect(within(details).getByRole('link', { name: 'Northwind' })).toHaveAttribute('href', '/organizations/1')
    expect(within(details).getByRole('link', { name: 'Priya Shah' })).toHaveAttribute('href', '/contacts/7')
    expect(within(details).getByText('50%')).toBeInTheDocument()
    expect(within(details).getByText('$24,250 USD')).toBeInTheDocument()
    expect(within(details).getByText('Expected close')).toBeInTheDocument()
    expect(await screen.findByText('Pricing call with the buyer')).toBeInTheDocument()
  })

  it('says who added it and who changed it last (R89)', async () => {
    renderAt('/deals/4', {
      ...routes,
      'GET /deals/4': { ...scanners, updated_by: 'Sam Okafor', updated_at: '2026-02-03T11:00:00' },
    })
    const details = await screen.findByRole('region', { name: 'Details' })
    expect(details).toHaveTextContent('Added by Alex Rivera, 1 Jan 2026')
    expect(details).toHaveTextContent('Last changed by Sam Okafor, 3 Feb 2026')
  })

  it('shows "Sample data" for a sample record (R88, R89)', async () => {
    const sample = { ...scanners, created_by: 'Sample data', updated_by: 'Sample data' }
    renderAt('/deals/4', { 'GET /deals/4': sample, 'GET /deals/4/timeline': [] })
    const details = await screen.findByRole('region', { name: 'Details' })
    expect(details).toHaveTextContent('Sample data, 1 Jan 2026')
    expect(details).not.toHaveTextContent('Added by')
  })

  it('changes the stage through the same rule as the board (R31)', async () => {
    const fetch = renderAt('/deals/4', {
      ...routes,
      'PUT /deals/4': (init: RequestInit | undefined) => ({ ...scanners, ...JSON.parse(String(init?.body)) }),
    })
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Stage' }), 'won')
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/deals/4', expect.objectContaining({ method: 'PUT' })))
    const put = fetch.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({ stage: 'won', name: 'Warehouse scanners', value: 48500 })
  })

  it('logs an activity on the deal (R51)', async () => {
    const fetch = renderAt('/deals/4', {
      ...routes,
      'POST /activities': (init: RequestInit | undefined) => ({ id: 51, ...JSON.parse(String(init?.body)) }),
    })
    await screen.findByText('Pricing call with the buyer')
    await userEvent.click(within(section('Timeline')).getByRole('button', { name: 'Log activity' }))
    await userEvent.type(screen.getByLabelText(/What happened/), 'Sent the contract')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Log activity' }))
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/activities', expect.anything()))
    const post = fetch.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ deal_id: 4 })
  })

  it('edits the deal, and goes back to the list after a delete', async () => {
    renderAt('/deals/4', {
      ...routes,
      'GET /deals/4/delete-impact': { activities: 0 },
      'DELETE /deals/4': new Response(null, { status: 204 }),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('dialog', { name: 'Edit deal' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('It has no activities. This cannot be undone.')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Deals list')).toBeInTheDocument()
  })

  it("calls a won deal's date its close date, and shows dashes for missing links", async () => {
    renderAt('/deals/4', { 'GET /deals/4': deal({ id: 4, stage: 'won' }), 'GET /deals/4/timeline': [] })
    expect(await screen.findByText('Close date')).toBeInTheDocument()
    expect(within(section('Details')).getAllByText('—')).toHaveLength(2)
  })

  it('says when the deal does not exist', async () => {
    renderAt('/deals/4', { 'GET /deals/4': missing })
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('says when the deal cannot be loaded', async () => {
    renderAt('/deals/4', { 'GET /deals/4': broken })
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.')
  })

  it('says when only the timeline cannot be loaded', async () => {
    renderAt('/deals/4', { 'GET /deals/4': scanners, 'GET /deals/4/timeline': broken })
    expect(
      await within(await screen.findByRole('region', { name: 'Timeline' })).findByRole('alert'),
    ).toBeInTheDocument()
  })
})
