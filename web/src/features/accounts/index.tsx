import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { RefreshCw, Plus, Search as SearchIcon } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  delete_account,
  fetch_accounts,
  patch_account,
  refresh_all_usage,
  refresh_usage,
  type Account,
} from '@/lib/api'
import { AccountsImportDialog } from './components/accounts-import-dialog'
import { AccountsTable } from './components/accounts-table'

export function Accounts() {
  const [page, set_page] = useState(1)
  const [page_size, set_page_size] = useState(10)
  const [search, set_search] = useState('')
  const [status, set_status] = useState('all')
  const [import_open, set_import_open] = useState(false)
  const [deleting, set_deleting] = useState<Account | null>(null)

  const { data, refetch, isFetching } = useQuery({
    queryKey: ['accounts', page, page_size, search, status],
    queryFn: () =>
      fetch_accounts({
        page,
        page_size,
        search,
        status: status === 'all' ? '' : status,
      }),
  })

  const refresh_one = useMutation({
    mutationFn: (account: Account) => refresh_usage(account.id),
    onSuccess: (result) => {
      if (result.ok) toast.success('Usage refreshed')
      else toast.error(result.error ?? 'usage refresh failed')
      refetch()
    },
  })

  const refresh_all = useMutation({
    mutationFn: refresh_all_usage,
    onSuccess: (result) => {
      toast.success(`Refreshed ${result.ok}, failed ${result.failed}`)
      refetch()
    },
  })

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { enabled?: boolean; reset?: boolean } }) =>
      patch_account(id, body),
    onSuccess: () => refetch(),
    onError: (error: Error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => delete_account(id),
    onSuccess: () => {
      toast.success('Account deleted')
      set_deleting(null)
      refetch()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const on_search = (value: string) => {
    set_search(value)
    set_page(1)
  }

  const on_status = (value: string) => {
    set_status(value)
    set_page(1)
  }

  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <div className='flex flex-wrap items-end justify-between gap-2'>
          <div>
            <h2 className='text-2xl font-bold tracking-tight'>Accounts</h2>
            <p className='text-muted-foreground'>
              Import Kiro accounts from JSON and manage their state.
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <Button
              variant='outline'
              size='sm'
              onClick={() => refresh_all.mutate()}
              disabled={refresh_all.isPending || isFetching}
            >
              <RefreshCw
                className={refresh_all.isPending ? 'animate-spin' : ''}
              />
              Refresh usage
            </Button>
            <Button size='sm' onClick={() => set_import_open(true)}>
              <Plus />
              Import JSON
            </Button>
          </div>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative w-full max-w-xs'>
            <SearchIcon className='absolute inset-s-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={search}
              onChange={(e) => on_search(e.target.value)}
              placeholder='Search account...'
              className='ps-8'
            />
          </div>
          <Select value={status} onValueChange={on_status}>
            <SelectTrigger className='w-40'>
              <SelectValue placeholder='State' />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>All states</SelectItem>
              <SelectItem value='ok'>ok</SelectItem>
              <SelectItem value='expired'>expired</SelectItem>
            </SelectContent>
          </Select>
          <span className='text-sm text-muted-foreground'>
            {data?.total ?? 0} accounts
          </span>
        </div>

        <AccountsTable
          data={data?.items ?? []}
          total={data?.total ?? 0}
          page={page}
          page_size={page_size}
          loading={isFetching}
          on_page={set_page}
          on_page_size={(size) => {
            set_page_size(size)
            set_page(1)
          }}
          on_refresh={(account) => refresh_one.mutate(account)}
          on_toggle={(account) =>
            patch.mutate({ id: account.id, body: { enabled: !account.enabled } })
          }
          on_reset={(account) =>
            patch.mutate({ id: account.id, body: { reset: true } })
          }
          on_delete={(account) => set_deleting(account)}
        />
      </Main>

      <AccountsImportDialog
        open={import_open}
        onOpenChange={set_import_open}
        onDone={() => refetch()}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) set_deleting(null)
        }}
        title='Delete account'
        desc={`Delete ${deleting?.account_id ?? ''} from this panel? This does not revoke the Kiro account.`}
        destructive
        confirmText='Delete'
        isLoading={remove.isPending}
        handleConfirm={() => {
          if (deleting) remove.mutate(deleting.id)
        }}
      />
    </>
  )
}
