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
        header: '模型',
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
        header: '上下文',
        cell: ({ row }) => format_number(row.original.context),
      },
      {
        id: 'output',
        header: '输出',
        cell: ({ row }) => format_number(row.original.output),
      },
      {
        id: 'features',
        header: '特性',
        cell: ({ row }) => (
          <div className='flex flex-wrap gap-1'>
            {row.original.reasoning && <Badge variant='secondary'>推理</Badge>}
            {row.original.attachment && <Badge variant='secondary'>图片</Badge>}
            {row.original.variants.length > 0 && (
              <Badge variant='outline'>{row.original.variants.join('/')}</Badge>
            )}
          </div>
        ),
      },
      {
        id: 'rate',
        header: '倍率',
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
            <h2 className='text-2xl font-bold tracking-tight'>模型</h2>
            <p className='text-muted-foreground'>
              已连接账号可用的模型
            </p>
          </div>
          <Button
            variant='outline'
            size='sm'
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={isFetching ? 'animate-spin' : ''} />
            刷新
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
                    暂无模型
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
