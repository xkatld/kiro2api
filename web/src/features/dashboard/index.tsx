import { useQuery } from '@tanstack/react-query'
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { fetch_overview, format_number } from '@/lib/api'
import { cn } from '@/lib/utils'
import { RequestsChart } from './components/requests-chart'

const stat_cards = [
  { key: 'accounts', title: '账号', icon: Users, tone: 'text-sky-600 dark:text-sky-400' },
  { key: 'ok', title: '可用', icon: CheckCircle2, tone: 'text-emerald-600 dark:text-emerald-400' },
  { key: 'requests', title: '请求', icon: Activity, tone: 'text-violet-600 dark:text-violet-400' },
  { key: 'errors', title: '错误', icon: AlertTriangle, tone: 'text-amber-600 dark:text-amber-400' },
] as const

export function Dashboard() {
  const { data, refetch, isFetching, isPending } = useQuery({
    queryKey: ['overview'],
    queryFn: fetch_overview,
    refetchInterval: 30_000,
  })
  const accounts = data?.accounts
  const stats = data?.stats

  const values = {
    accounts: {
      value: accounts?.total ?? 0,
      hint: `${accounts?.enabled ?? 0} 个已启用`,
    },
    ok: {
      value: accounts?.ok ?? 0,
      hint: `${accounts?.expired ?? 0} 个已过期 · ${accounts?.cooling ?? 0} 个冷却中`,
    },
    requests: {
      value: format_number(stats?.total ?? 0),
      hint: `输入 ${format_number(stats?.input_tokens ?? 0)} / 输出 ${format_number(stats?.output_tokens ?? 0)}`,
    },
    errors: {
      value: format_number(stats?.errors ?? 0),
      hint: `${accounts?.full ?? 0} 个额度用尽`,
    },
  }

  const models = (stats?.models ?? []).slice(0, 8)
  const max_total = Math.max(1, ...models.map((m) => m.total))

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
            <h2 className='text-2xl font-bold tracking-tight'>概览</h2>
            <p className='text-muted-foreground'>账号、请求与用量概览</p>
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

        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          {stat_cards.map(({ key, title, icon: Icon, tone }) => (
            <Card key={key} className='gap-3 py-5'>
              <CardHeader className='flex flex-row items-center justify-between space-y-0 px-5'>
                <CardTitle className='text-sm font-medium text-muted-foreground'>
                  {title}
                </CardTitle>
                <Icon className={cn('size-4', tone)} />
              </CardHeader>
              <CardContent className='px-5'>
                {isPending ? (
                  <>
                    <Skeleton className='h-8 w-16' />
                    <Skeleton className='mt-2 h-3 w-28' />
                  </>
                ) : (
                  <>
                    <div className='text-2xl font-bold tabular-nums'>
                      {values[key].value}
                    </div>
                    <p className='mt-1 text-xs text-muted-foreground'>
                      {values[key].hint}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        <div className='grid gap-4 lg:grid-cols-7'>
          <Card className='lg:col-span-4'>
            <CardHeader>
              <CardTitle>请求趋势</CardTitle>
              <CardDescription>最近 14 天成功与失败</CardDescription>
            </CardHeader>
            <CardContent className='ps-2'>
              {isPending ? (
                <Skeleton className='mx-4 h-80' />
              ) : (
                <RequestsChart days={stats?.days ?? []} />
              )}
            </CardContent>
          </Card>

          <Card className='lg:col-span-3'>
            <CardHeader>
              <CardTitle>模型排行</CardTitle>
              <CardDescription>按请求数排序</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className='hover:bg-transparent'>
                    <TableHead>模型</TableHead>
                    <TableHead className='text-end'>请求</TableHead>
                    <TableHead className='text-end'>Token</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isPending ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i}>
                        <TableCell><Skeleton className='h-4 w-28' /></TableCell>
                        <TableCell><Skeleton className='ms-auto h-4 w-10' /></TableCell>
                        <TableCell><Skeleton className='ms-auto h-4 w-12' /></TableCell>
                      </TableRow>
                    ))
                  ) : models.length ? (
                    models.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className='max-w-40 font-medium'>
                          <div className='truncate'>{m.id}</div>
                          <div className='mt-1 h-1 w-full overflow-hidden rounded-full bg-muted'>
                            <div
                              className='h-full rounded-full bg-primary'
                              style={{ width: `${(m.total / max_total) * 100}%` }}
                            />
                          </div>
                        </TableCell>
                        <TableCell className='text-end tabular-nums'>
                          {format_number(m.total)}
                        </TableCell>
                        <TableCell className='text-end tabular-nums'>
                          {format_number(m.input_tokens + m.output_tokens)}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow className='hover:bg-transparent'>
                      <TableCell
                        colSpan={3}
                        className='h-24 text-center text-muted-foreground'
                      >
                        暂无请求
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </Main>
    </>
  )
}