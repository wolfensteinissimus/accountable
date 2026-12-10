import { NavLink } from 'react-router'
import { Building2, Columns3, Handshake, LayoutDashboard, Users } from 'lucide-react'
import { ModeToggle } from './ModeToggle'

const ITEMS = [
  { to: '/', label: 'Home', title: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/pipeline', label: 'Pipeline', title: 'Pipeline', icon: Columns3, end: false },
  { to: '/deals', label: 'Deals', title: 'Deals', icon: Handshake, end: false },
  { to: '/contacts', label: 'Contacts', title: 'Contacts', icon: Users, end: false },
  { to: '/organizations', label: 'Orgs', title: 'Organizations', icon: Building2, end: false },
]

export function Rail() {
  return (
    <nav className="rail" aria-label="Main">
      <div className="rail-mark" aria-label="Accountable">
        A
      </div>
      {ITEMS.map(({ to, label, title, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          title={title}
          className={({ isActive }) => `rail-link${isActive ? ' active' : ''}`}
        >
          <Icon size={22} strokeWidth={1.8} aria-hidden />
          <span>{label}</span>
        </NavLink>
      ))}
      <ModeToggle />
    </nav>
  )
}
