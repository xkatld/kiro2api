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
import { RequestsChart } from './components/requests-chart'

export function Dashboard() {
  const { data, refetch, isFetching } = useQuery({
    queryKey: ['overview'],
    queryFn: fetch_overview,
  })
  const accounts = data?.accounts
  const stats = data?.stats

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
            <p className='text-muted-foreground'>
              账号、请求与用量概览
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

        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>账号</CardTitle>
              <Users className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>{accounts?.total ?? 0}</div>
              <p className='text-xs text-muted-foreground'>
                {accounts?.enabled ?? 0} 个已启用
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>可用</CardTitle>
              <CheckCircle2 className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>{accounts?.ok ?? 0}</div>
              <p className='text-xs text-muted-foreground'>
                {accounts?.expired ?? 0} 个已过期，{accounts?.cooling ?? 0} 个冷却中
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>请求</CardTitle>
              <Activity className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>
                {format_number(stats?.total ?? 0)}
              </div>
              <p className='text-xs text-muted-foreground'>
                输入 {format_number(stats?.input_tokens ?? 0)} / 输出{' '}
                {format_number(stats?.output_tokens ?? 0)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>错误</CardTitle>
              <AlertTriangle className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>
                {format_number(stats?.errors ?? 0)}
              </div>
              <p className='text-xs text-muted-foreground'>
                {accounts?.full ?? 0} 个额度用尽
              </p>
            </CardContent>
          </Card>
        </div>

        <div className='grid gap-4 lg:grid-cols-7'>
          <Card className='lg:col-span-4'>
            <CardHeader>
              <CardTitle>请求</CardTitle>
              <CardDescription>最近 14 天</CardDescription>
            </CardHeader>
            <CardContent className='ps-2'>
              <RequestsChart days={stats?.days ?? []} />
            </CardContent>
          </Card>

          <Card className='lg:col-span-3'>
            <CardHeader>
              <CardTitle>模型排行</CardTitle>
              <CardDescription>按模型统计</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>模型</TableHead>
                    <TableHead className='text-end'>请求</TableHead>
                    <TableHead className='text-end'>Token</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(stats?.models ?? []).slice(0, 8).map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className='max-w-40 truncate font-medium'>
                        {m.id}
                      </TableCell>
                      <TableCell className='text-end'>{m.total}</TableCell>
                      <TableCell className='text-end'>
                        {format_number(m.input_tokens + m.output_tokens)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!(stats?.models ?? []).length && (
                    <TableRow>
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

        <p className='text-xs text-muted-foreground'>
          插件版本 {data?.plugin_version ?? '-'} · 监听 {data?.listen ?? '-'} ·{' '}
          {data?.api_keys ?? 0} 个配置密钥
        </p>
      </Main>
    </>
  )
}
