export type Limit = { kind: string; percentUsed: number; resetsAt?: string }

export type Session = {
  id: string
  name: string
  title: string
  status: 'busy' | 'waiting' | 'idle'
  isThis: boolean
  cwd: string
  isOtherFolder: boolean
  inSourceControl: boolean
  branch?: string
  context?: number
  window?: number
  weekPct?: number
  fiveHourPct?: number
  cacheExpiresAt?: number
  turnExpiresAt?: number
}

export type Month = {
  label: string
  weekPct: number
  todayPct: number
  previous?: { label: string; weekPct: number }
}

export type Panel = {
  limits: Limit[]
  month?: Month
  sessions: Session[]
  updatedAt: number
  error?: string
}

declare module 'claude-code' {
  interface PluginState {
    'johnny-cache': {
      panel: Shaped<Panel | null>
      warming: Shaped<string[]>
      compact: Shaped<boolean>
      autoWarm: Shaped<Record<string, number>>
      autoNote: Shaped<Record<string, string>>
    }
  }
}
