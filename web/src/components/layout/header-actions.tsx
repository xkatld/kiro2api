import { ConfigDrawer } from '@/components/config-drawer'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'

export function HeaderActions() {
  return (
    <>
      <Search className='me-auto max-sm:hidden' />
      <div className='ms-auto flex items-center gap-1 sm:ms-0 sm:gap-2'>
        <ThemeSwitch className='max-sm:hidden' />
        <ConfigDrawer />
        <ProfileDropdown />
      </div>
    </>
  )
}