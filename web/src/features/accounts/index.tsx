import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { RefreshCw, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { SearchInput } from '@/components/search-input'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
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

function match_status(account: Account, status: string) {
  if (status === 'disabled') return !account.enabled
  if (status === 'cooling') return account.enabled && account.cooldown_until > Date.now()
  if (status === 'full') return account.enabled && account.full
  return true
}

export function Accounts() {
  const [page, set_page] = useState(1)
  const [page_size, set_page_size] = useState(10)
  const [search, set_search] = useState('')
  const [status, set_status] = useState('all')
  const [import_open, set_import_open] = useState(false)
  const [deleting, set_deleting] = useState<Account | null>(null)
  const debounced_search = useDebouncedValue(search)
  const client_filter = ['disabled', 'cooling', 'full'].includes(status)

  const { data, refetch, isFetching, isPending } = useQuery({
    queryKey: [
      'accounts',
      client_filter ? 1 : page,
      client_filter ? 200 : page_size,
      debounced_search,
      client_filter ? 'all' : status,
    ],
    queryFn: () =>
      fetch_accounts({
        page: client_filter ? 1 : page,
        page_size: client_filter ? 200 : page_size,
        search: debounced_search,
        status: status === 'all' || client_filter ? '' : status,
      }),
  })

  const filtered = client_filter
    ? (data?.items ?? []).filter((a) => match_status(a, status))
    : (data?.items ?? [])
  const items = client_filter
    ? filtered.slice((page - 1) * page_size, page * page_size)
    : filtered

  const refresh_one = useMutation({
    mutationFn: (account: Account) => refresh_usage(account.id),
    onSuccess: (result) => {
      if (result.ok) toast.success('用量已刷新')
      else toast.error(result.error ?? '用量刷新失败')
      refetch()
    },
  })

  const refresh_all = useMutation({
    mutationFn: refresh_all_usage,
    onSuccess: (result) => {
      toast.success(`刷新成功 ${result.ok}，失败 ${result.failed}`)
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
      toast.success('账号已删除')
      set_deleting(null)
      refetch()
    },
    onError: (error: Error) => toast.error(error.message),
  })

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
            <h2 className='text-2xl font-bold tracking-tight'>账号</h2>
            <p className='text-muted-foreground'>
              从 JSON 导入 Kiro 账号并管理状态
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
              刷新用量
            </Button>
            <Button size='sm' onClick={() => set_import_open(true)}>
              <Plus />
              导入 JSON
            </Button>
          </div>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <SearchInput
            value={search}
            on_change={(value) => {
              set_search(value)
              set_page(1)
            }}
            placeholder='搜索账号'
          />
          <Select
            value={status}
            onValueChange={(value) => {
              set_status(value)
              set_page(1)
            }}
          >
            <SelectTrigger className='w-40'>
              <SelectValue placeholder='状态' />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>全部状态</SelectItem>
              <SelectItem value='ok'>正常</SelectItem>
              <SelectItem value='expired'>已过期</SelectItem>
              <SelectItem value='cooling'>冷却中</SelectItem>
              <SelectItem value='full'>额度用尽</SelectItem>
              <SelectItem value='disabled'>已禁用</SelectItem>
            </SelectContent>
          </Select>
          <span className='text-sm text-muted-foreground'>
            {client_filter ? `${filtered.length} 个匹配` : `${data?.total ?? 0} 个账号`}
          </span>
        </div>

        <AccountsTable
          data={items}
          total={client_filter ? filtered.length : (data?.total ?? 0)}
          page={page}
          page_size={page_size}
          loading={isFetching}
          first_loading={isPending}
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
        title='删除账号'
        desc={`从面板删除 ${deleting?.account_id ?? ''}？不会吊销 Kiro 账号。`}
        destructive
        confirmText='删除'
        isLoading={remove.isPending}
        handleConfirm={() => {
          if (deleting) remove.mutate(deleting.id)
        }}
      />
    </>
  )
}