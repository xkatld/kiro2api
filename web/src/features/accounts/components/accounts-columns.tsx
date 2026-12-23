import { type ColumnDef } from '@tanstack/react-table'
import { Badge } from '@/components/ui/badge'
import { DataTableColumnHeader } from '@/components/data-table'
import { type Account, format_time } from '@/lib/api'
import { AccountRowActions } from './account-row-actions'
import { AccountUsageCell } from './account-usage'

export type AccountActions = {
  on_refresh: (account: Account) => void
  on_toggle: (account: Account) => void
  on_reset: (account: Account) => void
  on_delete: (account: Account) => void
}

function state_of(account: Account) {
  if (!account.enabled) return { label: 'disabled', variant: 'outline' as const }
  if (account.state === 'expired') return { label: 'expired', variant: 'destructive' as const }
  if (account.cooldown_until > Date.now()) return { label: 'cooling', variant: 'secondary' as const }
  if (account.full) return { label: 'used up', variant: 'secondary' as const }
  return { label: 'ok', variant: 'default' as const }
}

export function accounts_columns(actions: AccountActions): ColumnDef<Account>[] {
  return [
    {
      accessorKey: 'account_id',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Account' />
      ),
      cell: ({ row }) => {
        const account = row.original
        return (
          <div className='flex flex-col gap-0.5'>
            <span className='max-w-56 truncate font-medium'>
              {account.account_id}
            </span>
            <span className='text-xs text-muted-foreground'>
              {[account.login_provider, account.region, account.plan]
                .filter(Boolean)
                .join(' · ') || account.id}
            </span>
          </div>
        )
      },
      enableHiding: false,
    },
    {
      id: 'state',
      header: 'State',
      cell: ({ row }) => {
        const state = state_of(row.original)
        return <Badge variant={state.variant}>{state.label}</Badge>
      },
    },
    {
      id: 'usage',
      header: 'Usage',
      cell: ({ row }) => <AccountUsageCell account={row.original} />,
    },
    {
      id: 'requests',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Requests' />
      ),
      cell: ({ row }) => {
        const stats = row.original.stats
        return (
          <div className='flex flex-col text-sm'>
            <span>{stats.requests ?? 0}</span>
            <span className='text-xs text-muted-foreground'>
              {stats.errors ?? 0} errors
            </span>
          </div>
        )
      },
    },
    {
      id: 'expires',
      header: 'Expires',
      cell: ({ row }) => (
        <span className='whitespace-nowrap text-xs text-muted-foreground'>
          {format_time(row.original.expires)}
        </span>
      ),
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <AccountRowActions account={row.original} {...actions} />
      ),
      enableSorting: false,
      enableHiding: false,
    },
  ]
}
