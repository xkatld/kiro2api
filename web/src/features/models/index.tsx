import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { type ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table'
import { RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ConfigDrawer } from '@/components/config-drawer'
import { DataTablePagination } from '@/components/data-table'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { fetch_models, format_number, type ModelItem } from '@/lib/api'

export function Models() {
  const [page_size, set_page_size] = useState(10)
  const { data, refetch, isFetching } = useQuery({
    queryKey: ['models'],
    queryFn: fetch_models,
  })

  const columns = useMemo<ColumnDef<ModelItem>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Model',
        cell: ({ row }) => (
          <div className='flex flex-col'>
            <span className='font-medium'>{row.original.name}</span>
            <span className='text-xs text-muted-foreground'>
              {row.original.id}
            </span>
          </div>
        ),
      },
      {
        id: 'context',
        header: 'Context',
        cell: ({ row }) => format_number(row.original.context),
      },
      {
        id: 'output',
        header: 'Output',
        cell: ({ row }) => format_number(row.original.output),
      },
      {
        id: 'features',
        header: 'Features',
        cell: ({ row }) => (
          <div className='flex flex-wrap gap-1'>
            {row.original.reasoning && <Badge variant='secondary'>reasoning</Badge>}
            {row.original.attachment && <Badge variant='secondary'>image</Badge>}
            {row.original.variants.length > 0 && (
              <Badge variant='outline'>{row.original.variants.join('/')}</Badge>
            )}
          </div>
        ),
      },
      {
        id: 'rate',
        header: 'Rate',
        cell: ({ row }) =>
          row.original.rate != null ? `${row.original.rate}x` : '-',
      },
    ],
    []
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: data?.items ?? [],
    columns,
    state: { pagination: { pageIndex: 0, pageSize: page_size } },
    onPaginationChange: (updater) => {
      const next =
        typeof updater === 'function'
          ? updater({ pageIndex: 0, pageSize: page_size })
          : updater
      set_page_size(next.pageSize)
    },
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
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
            <h2 className='text-2xl font-bold tracking-tight'>Models</h2>
            <p className='text-muted-foreground'>
              Models the connected Kiro account can serve.
            </p>
          </div>
          <Button
            variant='outline'
            size='sm'
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={isFetching ? 'animate-spin' : ''} />
            Refresh
          </Button>
        </div>

        <div className='overflow-hidden rounded-md border'>
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((header_group) => (
                <TableRow key={header_group.id}>
                  {header_group.headers.map((header) => (
                    <TableHead key={header.id}>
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
              {table.getRowModel().rows.length ? (
                table.getRowModel().rows.map((row) => (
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
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className='h-24 text-center text-muted-foreground'
                  >
                    No models.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <DataTablePagination table={table} className='mt-auto' />
      </Main>
    </>
  )
}
