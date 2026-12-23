import axios from 'axios'

export const api = axios.create({ baseURL: '/', timeout: 120000 })

export type UsageWindow = {
  name: string
  used: number
  display: string
  amount?: number
  limit?: number
  unit?: string
  resetsAt?: string
  runsOutAt?: string
  aside?: boolean
  credits?: boolean
}

export type AccountUsage = {
  plan?: string
  user?: string
  windows?: UsageWindow[]
}

export type AccountStats = {
  requests: number
  errors: number
  last_used: number
  last_error: string
}

export type Account = {
  id: string
  account_id: string
  uid: string
  enabled: boolean
  state: string
  error: string
  plan: string
  region: string
  login_provider: string
  method: string
  expires: number
  usage: AccountUsage | null
  usage_at: number
  created_at: number
  updated_at: number
  cooldown_until: number
  full: boolean
  stats: AccountStats
}

export type AccountsPage = {
  items: Account[]
  total: number
  page: number
  page_size: number
}

export type DayStats = {
  date: string
  total: number
  ok: number
  errors: number
  input_tokens: number
  output_tokens: number
}

export type Overview = {
  accounts: {
    total: number
    enabled: number
    ok: number
    expired: number
    cooling: number
    full: number
  }
  stats: {
    total: number
    ok: number
    errors: number
    input_tokens: number
    output_tokens: number
    days: DayStats[]
    models: { id: string; total: number; ok: number; errors: number; input_tokens: number; output_tokens: number }[]
  }
  plugin_version: string
  listen: string
  api_keys: number
  started_at: number
}

export type ModelItem = {
  id: string
  name: string
  context: number
  output: number
  reasoning: boolean
  attachment: boolean
  rate: number | null
  variants: string[]
}

export type ImportResult = {
  ok: boolean
  id: string
  account_id: string
  error?: string
}

export async function fetch_overview() {
  const { data } = await api.get<Overview>('/api/overview')
  return data
}

export async function fetch_accounts(params: {
  page: number
  page_size: number
  search?: string
  status?: string
}) {
  const { data } = await api.get<AccountsPage>('/api/accounts', { params })
  return data
}

export async function import_accounts(text: string) {
  const { data } = await api.post<{ results: ImportResult[]; imported: number; failed: number }>(
    '/api/accounts/import',
    { json: text }
  )
  return data
}

export async function refresh_usage(id: string) {
  const { data } = await api.post<{ ok: boolean; error?: string; usage?: AccountUsage }>(
    `/api/accounts/${id}/refresh`
  )
  return data
}

export async function refresh_all_usage() {
  const { data } = await api.post<{ ok: number; failed: number }>('/api/accounts/refresh')
  return data
}

export async function patch_account(id: string, body: { enabled?: boolean; reset?: boolean }) {
  const { data } = await api.patch<{ account: Account }>(`/api/accounts/${id}`, body)
  return data
}

export async function delete_account(id: string) {
  const { data } = await api.delete<{ ok: boolean }>(`/api/accounts/${id}`)
  return data
}

export async function fetch_models() {
  const { data } = await api.get<{ items: ModelItem[] }>('/api/models')
  return data
}

export function format_time(ms: number) {
  if (!ms) return '-'
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function format_number(n: number) {
  if (!n) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}
