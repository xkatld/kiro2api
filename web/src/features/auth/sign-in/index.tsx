import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { login } from '@/lib/api'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function SignIn() {
  const navigate = useNavigate()
  const [username, set_username] = useState('')
  const [password, set_password] = useState('')
  const [error, set_error] = useState('')
  const [loading, set_loading] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    set_loading(true)
    set_error('')
    try {
      await login(username, password)
      navigate({ to: '/' })
    } catch {
      set_error('Invalid username or password')
    } finally {
      set_loading(false)
    }
  }

  return (
    <div className='flex min-h-svh items-center justify-center p-4'>
      <Card className='w-full max-w-sm'>
        <CardHeader>
          <CardTitle className='text-2xl'>kiro2api</CardTitle>
          <CardDescription>Sign in to the admin panel</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className='space-y-4'>
            <div className='space-y-2'>
              <Label htmlFor='username'>Username</Label>
              <Input
                id='username'
                value={username}
                onChange={(e) => set_username(e.target.value)}
                autoComplete='username'
                required
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='password'>Password</Label>
              <Input
                id='password'
                type='password'
                value={password}
                onChange={(e) => set_password(e.target.value)}
                autoComplete='current-password'
                required
              />
            </div>
            {error && <p className='text-sm text-destructive'>{error}</p>}
            <Button type='submit' className='w-full' disabled={loading}>
              {loading ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
