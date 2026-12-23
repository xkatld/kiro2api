import { useMemo } from 'react'
import {
  type PaginationState,
  type Updater,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type Account } from '@/lib/api'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  DataTablePagination,
  TableEmpty,
  TableSkeleton,
} from '@/components/data-table'
import { accounts_columns, type AccountActions } from './accounts-columns'
import { AccountsCards } from './accounts-cards'

type AccountsTableProps = AccountActions & {
  data: Account[]
  total: number
  page: number
  page_size: number
  loading: boolean
  first_loading: boolean
  on_page: (page: number) => void
  on_page_size: (size: number) => void
}

export function AccountsTable({
  data,
  total,
  page,
  page_size,
  loading,
  first_loading,
  on_page,
  on_page_size,
  on_refresh,
  on_toggle,
  on_reset,
  on_delete,
}: AccountsTableProps) {
  const columns = useMemo(
    () => accounts_columns({ on_refresh, on_toggle, on_reset, on_delete }),
    [on_refresh, on_toggle, on_reset, on_delete]
  )

  const pagination: PaginationState = {
    pageIndex: Math.max(0, page - 1),
    pageSize: page_size,
  }

  const on_pagination_change = (updater: Updater<PaginationState>) => {
    const next =
      typeof updater === 'function' ? updater(pagination) : updater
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
    getSortedRowModel: getSortedRowModel(),
  })

  return (
    <div className='flex flex-1 flex-col gap-4'>
      <div className={cn('md:hidden', loading && !first_loading && 'opacity-60')}>
        <AccountsCards
          data={data}
          first_loading={first_loading}
          on_refresh={on_refresh}
          on_toggle={on_toggle}
          on_reset={on_reset}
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
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan}
                    className='bg-muted/50'
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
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
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          ) : (
            <TableEmpty
              columns={columns.length}
              icon={Users}
              text='暂无账号，导入 JSON 添加'
            />
          )}
        </Table>
      </div>
      <DataTablePagination table={table} className='mt-auto' />
    </div>
  )
}