import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Plus, Search as SearchIcon } from 'lucide-react'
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
  delete_key,
  fetch_keys,
  patch_key,
  rotate_key,
  type ApiKey,
} from '@/lib/api'
import { KeysCreateDialog } from './components/keys-create-dialog'
import { KeysTable } from './components/keys-table'

export function Keys() {
  const [page, set_page] = useState(1)
  const [page_size, set_page_size] = useState(10)
  const [search, set_search] = useState('')
  const [create_open, set_create_open] = useState(false)
  const [deleting, set_deleting] = useState<ApiKey | null>(null)

  const { data, refetch, isFetching } = useQuery({
    queryKey: ['keys', page, page_size, search],
    queryFn: () => fetch_keys({ page, page_size, search }),
  })

  const patch = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      patch_key(id, { enabled }),
    onSuccess: () => refetch(),
    onError: (error: Error) => toast.error(error.message),
  })

  const rotate = useMutation({
    mutationFn: (id: string) => rotate_key(id),
    onSuccess: () => {
      toast.success('密钥已轮换')
      refetch()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => delete_key(id),
    onSuccess: () => {
      toast.success('密钥已删除')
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
            <h2 className='text-2xl font-bold tracking-tight'>API 密钥</h2>
            <p className='text-muted-foreground'>
              Anthropic 客户端使用的密钥，限制按密钥生效
            </p>
          </div>
          <Button size='sm' onClick={() => set_create_open(true)}>
            <Plus />
            创建密钥
          </Button>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative w-full max-w-xs'>
            <SearchIcon className='absolute inset-s-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={search}
              onChange={(e) => {
                set_search(e.target.value)
                set_page(1)
              }}
              placeholder='搜索密钥'
              className='ps-8'
            />
          </div>
          <span className='text-sm text-muted-foreground'>
            {data?.total ?? 0} 个密钥
          </span>
        </div>

        <KeysTable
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
          on_toggle={(key) => patch.mutate({ id: key.id, enabled: !key.enabled })}
          on_rotate={(key) => rotate.mutate(key.id)}
          on_delete={(key) => set_deleting(key)}
        />
      </Main>

      <KeysCreateDialog
        open={create_open}
        onOpenChange={set_create_open}
        onDone={() => refetch()}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) set_deleting(null)
        }}
        title='删除 API 密钥'
        desc={`删除密钥 ${deleting?.name ?? ''}？使用它的客户端将无法继续请求。`}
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
