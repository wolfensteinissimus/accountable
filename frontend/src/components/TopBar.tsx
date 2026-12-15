import { Search } from './Search'
import { UserMenu } from './UserMenu'

/**
 * The 40 px row at the top of the main area on every page (§5.3): the search box on the left
 * and the user menu's button at the right end. No fill, no line under it, and it scrolls with
 * the page; the main column's gap puts the page header 24 px below.
 */
export function TopBar() {
  return (
    <div className="top-bar">
      <div className="top-bar-search">
        <Search />
      </div>
      <div className="top-bar-end">
        <UserMenu />
      </div>
    </div>
  )
}
