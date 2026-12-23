import {
  Copy,
  MoreHorizontal,
  RefreshCw,
  RotateCcw,
  Trash2,
  Power,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { type Account } from '@/lib/api'

type RowActionsProps = {
  account: Account
  on_refresh: (account: Account) => void
  on_toggle: (account: Account) => void
  on_reset: (account: Account) => void
  on_delete: (account: Account) => void
}

export function AccountRowActions({
  account,
  on_refresh,
  on_toggle,
  on_reset,
  on_delete,
}: RowActionsProps) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant='ghost' className='h-8 w-8 p-0'>
          <span className='sr-only'>Open menu</span>
          <MoreHorizontal className='h-4 w-4' />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-44'>
        <DropdownMenuLabel className='truncate'>
          {account.account_id}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => on_refresh(account)}>
          <RefreshCw />
          Refresh usage
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => on_toggle(account)}>
          <Power />
          {account.enabled ? 'Disable' : 'Enable'}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => on_reset(account)}>
          <RotateCcw />
          Reset state
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => navigator.clipboard?.writeText(account.id)}
        >
          <Copy />
          Copy account id
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant='destructive' onClick={() => on_delete(account)}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
