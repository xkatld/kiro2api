import { useMemo } from 'react'
import {
  type ColumnDef,
  type PaginationState,
  type Updater,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table'
import {
  Copy,
  KeyRound,
  MoreHorizontal,
  Power,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type ApiKey, format_time, mask_key } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  DataTablePagination,
  TableEmpty,
  TableSkeleton,
} from '@/components/data-table'
import { KeysCards } from './keys-cards'

type KeysTableProps = {
  data: ApiKey[]
  total: number
  page: number
  page_size: number
  loading: boolean
  first_loading: boolean
  on_page: (page: number) => void
  on_page_size: (size: number) => void
  on_toggle: (key: ApiKey) => void
  on_rotate: (key: ApiKey) => void
  on_delete: (key: ApiKey) => void
}

function copy_key(key: string) {
  navigator.clipboard?.writeText(key)
  toast.success('已复制密钥')
}

export function KeysTable({
  data,
  total,
  page,
  page_size,
  loading,
  first_loading,
  on_page,
  on_page_size,
  on_toggle,
  on_rotate,
  on_delete,
}: KeysTableProps) {
  const columns = useMemo<ColumnDef<ApiKey>[]>(
    () => [
      {
        accessorKey: 'name',
        header: '名称',
        cell: ({ row }) => (
          <span className='font-medium'>{row.original.name}</span>
        ),
      },
      {
        id: 'key',
        header: '密钥',
        cell: ({ row }) => (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type='button'
                className='flex items-center gap-1.5 rounded text-muted-foreground hover:text-foreground'
                onClick={() => copy_key(row.original.key)}
              >
                <code className='rounded bg-muted px-1.5 py-0.5 font-mono text-xs'>
                  {mask_key(row.original.key)}
                </code>
                <Copy className='size-3.5' />
              </button>
            </TooltipTrigger>
            <TooltipContent>点击复制完整密钥</TooltipContent>
          </Tooltip>
        ),
      },
      {
        id: 'state',
        header: '状态',
        cell: ({ row }) => (
          <Badge
            variant='outline'
            className={
              row.original.enabled
                ? 'border-transparent bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent bg-muted text-muted-foreground'
            }
          >
            {row.original.enabled ? '启用' : '禁用'}
          </Badge>
        ),
      },
      {
        id: 'limits',
        header: '限制',
        cell: ({ row }) => {
          const k = row.original
          const parts = [
            k.rpm ? `${k.rpm} 次/分` : '',
            k.daily_limit ? `${k.daily_limit} 次/日` : '',
            k.concurrency ? `并发 ${k.concurrency}` : '',
          ].filter(Boolean)
          return (
            <span className='text-xs text-muted-foreground'>
              {parts.length ? parts.join(' · ') : '默认'}
            </span>
          )
        },
      },
      {
        id: 'models',
        header: '模型',
        cell: ({ row }) => {
          const models = row.original.models
          if (!models.length)
            return <span className='text-xs text-muted-foreground'>全部</span>
          const text = models.join(', ')
          return (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className='block max-w-44 truncate text-xs text-muted-foreground'>
                  {text}
                </span>
              </TooltipTrigger>
              <TooltipContent className='max-w-80'>{text}</TooltipContent>
            </Tooltip>
          )
        },
      },
      {
        id: 'requests',
        header: '请求',
        cell: ({ row }) => (
          <div className='flex flex-col text-sm'>
            <span className='tabular-nums'>{row.original.requests}</span>
            <span
              className={cn(
                'text-xs tabular-nums',
                row.original.errors > 0
                  ? 'text-destructive'
                  : 'text-muted-foreground'
              )}
            >
              {row.original.errors} 个错误
            </span>
          </div>
        ),
      },
      {
        id: 'last_used',
        header: '最近使用',
        cell: ({ row }) => (
          <span className='whitespace-nowrap text-xs text-muted-foreground'>
            {format_time(row.original.last_used_at)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant='ghost' className='h-8 w-8 p-0'>
                <span className='sr-only'>打开菜单</span>
                <MoreHorizontal className='h-4 w-4' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-44'>
              <DropdownMenuLabel className='truncate'>
                {row.original.name}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => on_toggle(row.original)}>
                <Power />
                {row.original.enabled ? '禁用' : '启用'}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => on_rotate(row.original)}>
                <RefreshCw />
                轮换密钥
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => copy_key(row.original.key)}>
                <Copy />
                复制密钥
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant='destructive'
                onClick={() => on_delete(row.original)}
              >
                <Trash2 />
                删除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      },
    ],
    [on_toggle, on_rotate, on_delete]
  )

  const pagination: PaginationState = {
    pageIndex: Math.max(0, page - 1),
    pageSize: page_size,
  }

  const on_pagination_change = (updater: Updater<PaginationState>) => {
    const next = typeof updater === 'function' ? updater(pagination) : updater
    if (next.pageSize !== page_size) on_page_size(next.pageSize)
    if (next.pageIndex + 1 !== page) on_page(next.pageIndex + 1)
  }

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { pagination },
    manualPagination: true,
    pageCount: Math.max(1, Math.ceil(total / page_size)),
    rowCount: total,
    onPaginationChange: on_pagination_change,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div className='flex flex-1 flex-col gap-4'>
      <div className={cn('md:hidden', loading && !first_loading && 'opacity-60')}>
        <KeysCards
          data={data}
          first_loading={first_loading}
          on_toggle={on_toggle}
          on_rotate={on_rotate}
          on_delete={on_delete}
        />
      </div>
      <div
        className={cn(
          'hidden overflow-hidden rounded-md border md:block',
          loading && !first_loading && 'opacity-60'
        )}
      >
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((header_group) => (
              <TableRow key={header_group.id} className='hover:bg-transparent'>
                {header_group.headers.map((header) => (
                  <TableHead key={header.id} className='bg-muted/50'>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          {first_loading ? (
            <TableSkeleton rows={page_size > 10 ? 10 : page_size} columns={columns.length} />
          ) : table.getRowModel().rows.length ? (
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          ) : (
            <TableEmpty
              columns={columns.length}
              icon={KeyRound}
              text='暂无密钥，先创建一个'
            />
          )}
        </Table>
      </div>
      <DataTablePagination table={table} className='mt-auto' />
    </div>
  )
}