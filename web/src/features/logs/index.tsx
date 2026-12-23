import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Search as SearchIcon, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { Badge } from '@/components/ui/badge'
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { clear_logs, fetch_logs, format_number, format_time } from '@/lib/api'

const PAGE_SIZE = 20

export function Logs() {
  const [page, set_page] = useState(1)
  const [status, set_status] = useState('all')
  const [search, set_search] = useState('')
  const [clear_open, set_clear_open] = useState(false)

  const { data, refetch, isFetching } = useQuery({
    queryKey: ['logs', page, status, search],
    queryFn: () =>
      fetch_logs({
        page,
        page_size: PAGE_SIZE,
        status: status === 'all' ? '' : status,
        search,
      }),
  })

  const clear = useMutation({
    mutationFn: clear_logs,
    onSuccess: () => {
      toast.success('日志已清空')
      set_clear_open(false)
      refetch()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const total = data?.total ?? 0
  const total_pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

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
            <h2 className='text-2xl font-bold tracking-tight'>日志</h2>
            <p className='text-muted-foreground'>
              最近的请求记录，含账号、模型、Token 与耗时
            </p>
          </div>
          <Button
            variant='outline'
            size='sm'
            onClick={() => set_clear_open(true)}
            disabled={!total}
          >
            <Trash2 />
            清空日志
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
              placeholder='搜索模型、密钥、账号'
              className='ps-8'
            />
          </div>
          <Select
            value={status}
            onValueChange={(value) => {
              set_status(value)
              set_page(1)
            }}
          >
            <SelectTrigger className='w-36'>
              <SelectValue placeholder='状态' />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>全部</SelectItem>
              <SelectItem value='ok'>成功</SelectItem>
              <SelectItem value='error'>失败</SelectItem>
            </SelectContent>
          </Select>
          <span className='text-sm text-muted-foreground'>{total} 条记录</span>
        </div>

        <div className={isFetching ? 'opacity-60' : ''}>
          <div className='overflow-hidden rounded-md border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>时间</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>密钥</TableHead>
                  <TableHead>账号</TableHead>
                  <TableHead>模型</TableHead>
                  <TableHead className='text-end'>Token</TableHead>
                  <TableHead className='text-end'>耗时</TableHead>
                  <TableHead>错误</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.items ?? []).length ? (
                  (data?.items ?? []).map((entry, index) => (
                    <TableRow key={`${entry.ts}-${index}`}>
                      <TableCell className='whitespace-nowrap text-xs'>
                        {format_time(entry.ts)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={entry.ok ? 'default' : 'destructive'}>
                          {entry.status}
                        </Badge>
                      </TableCell>
                      <TableCell className='max-w-32 truncate text-xs'>
                        {entry.key_name || '-'}
                      </TableCell>
                      <TableCell className='max-w-40 truncate text-xs'>
                        {entry.account_name || '-'}
                      </TableCell>
                      <TableCell className='max-w-40 truncate text-xs'>
                        {entry.model || '-'}
                      </TableCell>
                      <TableCell className='whitespace-nowrap text-end text-xs'>
                        {format_number((entry.input_tokens ?? 0) + (entry.output_tokens ?? 0))}
                      </TableCell>
                      <TableCell className='whitespace-nowrap text-end text-xs'>
                        {entry.duration_ms} ms
                      </TableCell>
                      <TableCell className='max-w-64 truncate text-xs text-muted-foreground'>
                        {entry.error || '-'}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className='h-24 text-center text-muted-foreground'
                    >
                      {isFetching ? '加载中...' : '暂无日志'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className='mt-4 flex items-center justify-between'>
            <span className='text-sm text-muted-foreground'>
              第 {page} / {total_pages} 页
            </span>
            <div className='flex items-center gap-2'>
              <Button
                variant='outline'
                size='sm'
                onClick={() => set_page((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                <ChevronLeft />
                上一页
              </Button>
              <Button
                variant='outline'
                size='sm'
                onClick={() => set_page((p) => Math.min(total_pages, p + 1))}
                disabled={page >= total_pages}
              >
                下一页
                <ChevronRight />
              </Button>
            </div>
          </div>
        </div>
      </Main>

      <ConfirmDialog
        open={clear_open}
        onOpenChange={set_clear_open}
        title='清空日志'
        desc='删除所有请求日志文件？此操作不可恢复。'
        destructive
        confirmText='清空'
        isLoading={clear.isPending}
        handleConfirm={() => clear.mutate()}
      />
    </>
  )
}
