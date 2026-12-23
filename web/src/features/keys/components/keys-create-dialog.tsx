import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { create_key, type ApiKey } from '@/lib/api'

type CreateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}

export function KeysCreateDialog({ open, onOpenChange, onDone }: CreateDialogProps) {
  const [name, set_name] = useState('')
  const [rpm, set_rpm] = useState('0')
  const [daily, set_daily] = useState('0')
  const [concurrency, set_concurrency] = useState('0')
  const [models, set_models] = useState('')
  const [created, set_created] = useState<ApiKey | null>(null)

  const mutation = useMutation({
    mutationFn: () =>
      create_key({
        name,
        rpm: Number(rpm) || 0,
        daily_limit: Number(daily) || 0,
        concurrency: Number(concurrency) || 0,
        models: models
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      }),
    onSuccess: (data) => {
      set_created(data.key)
      toast.success('API key created')
      onDone()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const close = (next: boolean) => {
    if (!next) {
      set_created(null)
      set_name('')
      set_models('')
    }
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Create API key</DialogTitle>
          <DialogDescription>
            Limits set to 0 use the defaults from config.yaml.
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <div className='space-y-3'>
            <Label>New key</Label>
            <div className='flex items-center gap-2'>
              <code className='flex-1 break-all rounded bg-muted px-2 py-1.5 text-xs'>
                {created.key}
              </code>
              <Button
                variant='outline'
                size='icon'
                onClick={() => {
                  navigator.clipboard?.writeText(created.key)
                  toast.success('Key copied')
                }}
              >
                <Copy className='h-4 w-4' />
              </Button>
            </div>
          </div>
        ) : (
          <div className='space-y-3'>
            <div className='space-y-2'>
              <Label htmlFor='key-name'>Name</Label>
              <Input
                id='key-name'
                value={name}
                onChange={(e) => set_name(e.target.value)}
                placeholder='claude-code'
              />
            </div>
            <div className='grid grid-cols-3 gap-2'>
              <div className='space-y-2'>
                <Label htmlFor='key-rpm'>RPM</Label>
                <Input id='key-rpm' value={rpm} onChange={(e) => set_rpm(e.target.value)} />
              </div>
              <div className='space-y-2'>
                <Label htmlFor='key-daily'>Daily</Label>
                <Input id='key-daily' value={daily} onChange={(e) => set_daily(e.target.value)} />
              </div>
              <div className='space-y-2'>
                <Label htmlFor='key-conc'>Concurrency</Label>
                <Input
                  id='key-conc'
                  value={concurrency}
                  onChange={(e) => set_concurrency(e.target.value)}
                />
              </div>
            </div>
            <div className='space-y-2'>
              <Label htmlFor='key-models'>Models</Label>
              <Input
                id='key-models'
                value={models}
                onChange={(e) => set_models(e.target.value)}
                placeholder='auto, claude-sonnet-4-5'
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant='outline' onClick={() => close(false)}>
            Close
          </Button>
          {!created && (
            <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating...' : 'Create'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
