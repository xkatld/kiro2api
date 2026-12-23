import {
  Copy,
  MoreHorizontal,
  RefreshCw,
  RotateCcw,
  Trash2,
  Power,
} from 'lucide-react'
import { toast } from 'sonner'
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
          <span className='sr-only'>打开菜单</span>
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
          刷新用量
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => on_toggle(account)}>
          <Power />
          {account.enabled ? '禁用' : '启用'}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => on_reset(account)}>
          <RotateCcw />
          重置状态
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            navigator.clipboard?.writeText(account.id)
            toast.success('已复制账号 ID')
          }}
        >
          <Copy />
          复制账号 ID
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant='destructive' onClick={() => on_delete(account)}>
          <Trash2 />
          删除
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
