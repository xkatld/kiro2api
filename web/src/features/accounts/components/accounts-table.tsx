import { useMemo } from 'react'
import {
  type PaginationState,
  type Updater,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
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
import { DataTablePagination } from '@/components/data-table'
import { accounts_columns, type AccountActions } from './accounts-columns'

type AccountsTableProps = AccountActions & {
  data: Account[]
  total: number
  page: number
  page_size: number
  loading: boolean
  on_page: (page: number) => void
  on_page_size: (size: number) => void
}

export function AccountsTable({
  data,
  total,
  page,
  page_size,
  loading,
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
      <div
        className={cn(
          'overflow-hidden rounded-md border',
          loading && 'opacity-60'
        )}
      >
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((header_group) => (
              <TableRow key={header_group.id} className='group/row'>
                {header_group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan}
                    className='bg-background'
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
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className='group/row'>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className='bg-background'>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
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
                  {loading ? 'Loading...' : 'No accounts. Import JSON to add.'}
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
