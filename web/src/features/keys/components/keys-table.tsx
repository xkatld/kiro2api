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
import { DataTablePagination } from '@/components/data-table'

type KeysTableProps = {
  data: ApiKey[]
  total: number
  page: number
  page_size: number
  loading: boolean
  on_page: (page: number) => void
  on_page_size: (size: number) => void
  on_toggle: (key: ApiKey) => void
  on_rotate: (key: ApiKey) => void
  on_delete: (key: ApiKey) => void
}

export function KeysTable({
  data,
  total,
  page,
  page_size,
  loading,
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
        header: 'Name',
        cell: ({ row }) => (
          <div className='flex flex-col gap-0.5'>
            <span className='font-medium'>{row.original.name}</span>
            <span className='text-xs text-muted-foreground'>{row.original.id}</span>
          </div>
        ),
      },
      {
        id: 'key',
        header: 'Key',
        cell: ({ row }) => (
          <div className='flex items-center gap-2'>
            <code className='rounded bg-muted px-1.5 py-0.5 text-xs'>
              {mask_key(row.original.key)}
            </code>
            <Button
              variant='ghost'
              size='icon'
              className='h-6 w-6'
              onClick={() => {
                navigator.clipboard?.writeText(row.original.key)
                toast.success('Key copied')
              }}
            >
              <Copy className='h-3.5 w-3.5' />
            </Button>
          </div>
        ),
      },
      {
        id: 'state',
        header: 'State',
        cell: ({ row }) => (
          <Badge variant={row.original.enabled ? 'default' : 'outline'}>
            {row.original.enabled ? 'enabled' : 'disabled'}
          </Badge>
        ),
      },
      {
        id: 'limits',
        header: 'Limits',
        cell: ({ row }) => {
          const k = row.original
          const parts = [
            k.rpm ? `${k.rpm} rpm` : '',
            k.daily_limit ? `${k.daily_limit}/day` : '',
            k.concurrency ? `${k.concurrency} conc` : '',
          ].filter(Boolean)
          return (
            <span className='text-xs text-muted-foreground'>
              {parts.length ? parts.join(' · ') : 'unlimited'}
            </span>
          )
        },
      },
      {
        id: 'models',
        header: 'Models',
        cell: ({ row }) => (
          <span className='text-xs text-muted-foreground'>
            {row.original.models.length ? row.original.models.join(', ') : 'all'}
          </span>
        ),
      },
      {
        id: 'requests',
        header: 'Requests',
        cell: ({ row }) => (
          <div className='flex flex-col text-sm'>
            <span>{row.original.requests}</span>
            <span className='text-xs text-muted-foreground'>
              {row.original.errors} errors
            </span>
          </div>
        ),
      },
      {
        id: 'last_used',
        header: 'Last used',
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
                {row.original.enabled ? 'Disable' : 'Enable'}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => on_rotate(row.original)}>
                <RefreshCw />
                Rotate key
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  navigator.clipboard?.writeText(row.original.key)
                  toast.success('Key copied')
                }}
              >
                <Copy />
                Copy key
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant='destructive'
                onClick={() => on_delete(row.original)}
              >
                <Trash2 />
                Delete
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
      <div className={cn('overflow-hidden rounded-md border', loading && 'opacity-60')}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((header_group) => (
              <TableRow key={header_group.id}>
                {header_group.headers.map((header) => (
                  <TableHead key={header.id} className='bg-background'>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className='bg-background'>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className='h-24 text-center text-muted-foreground'
                >
                  {loading ? 'Loading...' : 'No API keys. Create one to start.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <DataTablePagination table={table} className='mt-auto' />
    </div>
  )
}
