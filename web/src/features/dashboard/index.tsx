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
            <h2 className='text-2xl font-bold tracking-tight'>Dashboard</h2>
            <p className='text-muted-foreground'>
              Kiro accounts, requests and usage at a glance.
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

        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>Accounts</CardTitle>
              <Users className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>{accounts?.total ?? 0}</div>
              <p className='text-xs text-muted-foreground'>
                {accounts?.enabled ?? 0} enabled
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>Available</CardTitle>
              <CheckCircle2 className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>{accounts?.ok ?? 0}</div>
              <p className='text-xs text-muted-foreground'>
                {accounts?.expired ?? 0} expired, {accounts?.cooling ?? 0} cooling
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>Requests</CardTitle>
              <Activity className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>
                {format_number(stats?.total ?? 0)}
              </div>
              <p className='text-xs text-muted-foreground'>
                {format_number(stats?.input_tokens ?? 0)} in /{' '}
                {format_number(stats?.output_tokens ?? 0)} out tokens
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>Errors</CardTitle>
              <AlertTriangle className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>
                {format_number(stats?.errors ?? 0)}
              </div>
              <p className='text-xs text-muted-foreground'>
                {accounts?.full ?? 0} accounts used up
              </p>
            </CardContent>
          </Card>
        </div>

        <div className='grid gap-4 lg:grid-cols-7'>
          <Card className='lg:col-span-4'>
            <CardHeader>
              <CardTitle>Requests</CardTitle>
              <CardDescription>Last 14 days</CardDescription>
            </CardHeader>
            <CardContent className='ps-2'>
              <RequestsChart days={stats?.days ?? []} />
            </CardContent>
          </Card>

          <Card className='lg:col-span-3'>
            <CardHeader>
              <CardTitle>Top Models</CardTitle>
              <CardDescription>Requests by model</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Model</TableHead>
                    <TableHead className='text-end'>Requests</TableHead>
                    <TableHead className='text-end'>Tokens</TableHead>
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
                        No requests yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        <p className='text-xs text-muted-foreground'>
          Plugin version {data?.plugin_version ?? '-'} · listen {data?.listen ?? '-'} ·{' '}
          {data?.api_keys ?? 0} api keys
        </p>
      </Main>
    </>
  )
}
