import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limit, Month, Panel, Session } from '../types'

const PANE = 'johnny-cache'
const REFRESH_MS = 20_000
const STORE_FRESH_MS = 3 * 60_000
const CACHE_MS = 60 * 60_000
const DEFAULT_CONTEXT_LIMIT = 250_000
const WEEKS_PER_MONTH = 365.25 / 12 / 7

const COLOR_THIS = '#8200E1'
const COLOR_BAR = '#22629e'
const COLOR_HOT = '#c95a12'
const COLOR_TRACK = '#2b2b2f'
const COLOR_BAR_BORDER = '#3c3c42'
const COLOR_MONEY = '#505056'
const COLOR_CACHE = '#9a4510'
const COLOR_CACHE_COLD = '#55555a'

const panel = atom({ plugin: 'johnny-cache', key: 'panel' } as const, null, {
  shape: 'panel-2',
})
const warming = atom({ plugin: 'johnny-cache', key: 'warming' } as const, [], {
  shape: 'warming-1',
})
const compact = atom({ plugin: 'johnny-cache', key: 'compact' } as const, false, {
  shape: 'compact-1',
})
const autoWarm = atom({ plugin: 'johnny-cache', key: 'autoWarm' } as const, {}, {
  shape: 'auto-1',
})
const autoNote = atom({ plugin: 'johnny-cache', key: 'autoNote' } as const, {}, {
  shape: 'note-1',
})

const AUTO_TIMES = 3
const AUTO_BEFORE_MS = 4 * 60_000
const AUTO_LOG_MAX = 300
const WARM_GIVE_UP_MS = 3 * 60_000
const WARM_LOG_MAX = 500
const warmSentAt = new Map<string, number>()
let autoMerged = false

type Lang = 'en' | 'pt'

type Config = {
  lang: Lang
  price?: number
  currency: string
  contextLimit: number
}

const DEFAULT_CONFIG: Config = { lang: 'en', currency: '$', contextLimit: DEFAULT_CONTEXT_LIMIT }

const TEXT = {
  en: {
    title: 'Sessions',
    loading: 'Loading sessions…',
    limitsLater: 'Plan limits show up after the next reply.',
    thisSession: 'this session',
    context: 'Context',
    openNew: 'Time to open a new one',
    working: 'working · cache warm',
    waiting: 'waiting for you',
    warmingUp: 'warming…',
    coolsIn: (t: string) => `cache cools in ${t}`,
    cold: 'cache cold',
    warm: 'Warm',
    git: 'Git',
    open: 'Open',
    openFailed: (r: string) => `Could not open the session tab: ${r}`,
    ofWeek: 'of the week',
    of5h: 'of 5h',
    noValue: 'value —',
    today: 'today',
    used: 'used',
    unused: 'left unused',
    of: 'of',
    footer: 'I keep a close watch on this cache of mine.',
    noClaude: 'Could not find the Claude Code executable to list sessions.',
    failed: 'Update failed',
    warmMsg:
      '[johnny-cache] Just keeping the prompt cache warm: reply only "ok", without using any tools.',
    warmingThis: 'Warming this session’s cache.',
    warmingOther: (t: string) => `Warming the cache of "${t}".`,
    warmFailed: (t: string, r: string) => `Could not warm "${t}": ${r}`,
    auto: (n: number) => `auto ${n}×`,
    autoOn: (t: string) => `"${t}": the cache will be warmed by itself up to ${AUTO_TIMES} times.`,
    autoOff: (t: string) => `"${t}": automatic warming off.`,
    autoDone: (t: string) => `"${t}": the ${AUTO_TIMES} automatic warmings are done; automatic warming off.`,
    autoSpent: `auto ${AUTO_TIMES}/${AUTO_TIMES}`,
    autoIn: (m: number) => `auto: next warming in ${m} min`,
    autoNow: 'auto: warming now',
    autoBusy: 'auto: waits for the session to stop',
    autoNoDeadline: 'auto: no cache deadline known',
    autoCold: 'auto: cache already cold, not warming',
    gitAdded: (p: string) => `"${p}" added to Source Control.`,
    gitRemoved: (p: string) => `"${p}" removed from this window.`,
    gitFailed: (r: string) => `Could not open in VS Code: ${r}`,
    opened: 'Sessions panel opened.',
    before: 'before the panel',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    compactView: 'Compact',
    fullView: 'Full',
    week: 'wk',
    coldShort: 'cold',
    cmdOpen: 'Open the sessions panel (limits, context, value and cache)',
    cmdConfig: 'Set language, plan price, currency and context limit',
  },
  pt: {
    title: 'Sessões',
    loading: 'Carregando as sessões…',
    limitsLater: 'Os limites do plano aparecem depois da próxima resposta.',
    thisSession: 'esta sessão',
    context: 'Contexto',
    openNew: 'Hora de abrir outra',
    working: 'trabalhando · cache quente',
    waiting: 'esperando você',
    warmingUp: 'aquecendo…',
    coolsIn: (t: string) => `cache esfria em ${t}`,
    cold: 'cache frio',
    warm: 'Aquecer',
    git: 'Git',
    open: 'Abrir',
    openFailed: (r: string) => `Não deu para abrir a aba da sessão: ${r}`,
    ofWeek: 'da semana',
    of5h: 'das 5h',
    noValue: 'valor —',
    today: 'hoje',
    used: 'usou',
    unused: 'ficou sem usar',
    of: 'de',
    footer: 'I keep a close watch on this cache of mine.',
    noClaude: 'Não achei o executável do Claude Code para listar as sessões.',
    failed: 'Falha ao atualizar',
    warmMsg:
      '[johnny-cache] Só para manter o cache aquecido: responda apenas "ok", sem usar ferramentas.',
    warmingThis: 'Aquecendo o cache desta sessão.',
    warmingOther: (t: string) => `Aquecendo o cache de "${t}".`,
    warmFailed: (t: string, r: string) => `Não deu para aquecer "${t}": ${r}`,
    auto: (n: number) => `auto ${n}×`,
    autoOn: (t: string) => `"${t}": o cache vai ser aquecido sozinho até ${AUTO_TIMES} vezes.`,
    autoOff: (t: string) => `"${t}": aquecer sozinho desligado.`,
    autoDone: (t: string) => `"${t}": as ${AUTO_TIMES} aquecidas automáticas acabaram; aquecer sozinho desligado.`,
    autoSpent: `auto ${AUTO_TIMES}/${AUTO_TIMES}`,
    autoIn: (m: number) => `auto: próxima aquecida em ${m} min`,
    autoNow: 'auto: aquecendo agora',
    autoBusy: 'auto: espera a sessão parar',
    autoNoDeadline: 'auto: sem prazo de cache conhecido',
    autoCold: 'auto: cache já frio, não aquece',
    gitAdded: (p: string) => `"${p}" entrou no Controle do código-fonte.`,
    gitRemoved: (p: string) => `"${p}" saiu desta janela.`,
    gitFailed: (r: string) => `Não deu para abrir no VS Code: ${r}`,
    opened: 'Painel de sessões aberto.',
    before: 'antes do painel',
    months: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
    days: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
    compactView: 'Compacto',
    fullView: 'Completo',
    week: 'sem',
    coldShort: 'frio',
    cmdOpen: 'Abre o painel de sessões (limites, contexto, valor e cache)',
    cmdConfig: 'Define idioma, preço do plano, moeda e limite de contexto',
  },
}

type Agent = {
  sessionId: string
  name: string
  cwd: string
  status: 'busy' | 'waiting' | 'idle'
  kind?: string
}

type Stored = {
  context?: number
  window?: number
  cacheExpiresAt?: number
  at: number
}

type Share = {
  week: number
  fiveHour: number
  lastWeek?: number
  lastFiveHour?: number
}

type MonthHistory = {
  weekPct: number
  days: Record<string, number>
  sessions: Record<string, number>
  seeded?: boolean
}

const FIND_CLAUDE = [
  'command -v claude && exit 0',
  'for f in "$HOME"/.vscode-server/extensions/anthropic.claude-code-*/resources/native-binary/claude \\',
  '  "$HOME"/.vscode/extensions/anthropic.claude-code-*/resources/native-binary/claude \\',
  '  "$HOME"/.cursor/extensions/anthropic.claude-code-*/resources/native-binary/claude \\',
  '  "$HOME"/.local/bin/claude "$HOME"/.claude/local/claude; do',
  '  [ -x "$f" ] && last="$f"',
  'done',
  '[ -n "$last" ] && echo "$last"',
].join('\n')

const REVERSE = '(tac "$f" 2>/dev/null || tail -r "$f")'

const READ_TRANSCRIPT = [
  'f="$HOME/.claude/projects/$1/$2.jsonl"',
  '[ -f "$f" ] || exit 0',
  'grep -a \'"type":"custom-title"\' "$f" | tail -1',
  'grep -a \'"type":"ai-title"\' "$f" | tail -1',
  `${REVERSE} | grep -a -m 8 '"usage"'`,
].join('\n')

const READ_PATHS = [
  'f="$HOME/.claude/projects/$1/$2.jsonl"',
  '[ -f "$f" ] || exit 0',
  `${REVERSE} | grep -a -o -E '"(file_path|command|path|notebook_path)":"[^"]{0,400}' | head -80`,
].join('\n')

const FIND_WORKSPACES = [
  'ls -1t /mnt/c/Users/*/AppData/Roaming/Code/Workspaces/*/workspace.json \\',
  '  "$HOME/.config/Code/Workspaces"/*/workspace.json \\',
  '  "$HOME/Library/Application Support/Code/Workspaces"/*/workspace.json 2>/dev/null | head -20',
].join('\n')

type Workspace = { file: string; data: any; folders: string[] }

function folderPath(entry: any): string | undefined {
  if (typeof entry?.path === 'string') return entry.path
  if (typeof entry?.uri !== 'string') return undefined
  const m = /^[a-z-]+:\/\/[^/]*(\/.*)$/.exec(entry.uri)

  return m ? decodeURIComponent(m[1] ?? '') : undefined
}

async function findWorkspace($: any, cwd: string): Promise<Workspace | undefined> {
  const list = await $.process.run(['sh', '-c', FIND_WORKSPACES])
  for (const file of list.stdout.split('\n').filter(Boolean)) {
    const r = await $.process.run(['cat', file])
    if (r.exitCode !== 0) continue
    let data: any
    try {
      data = JSON.parse(r.stdout)
    } catch {
      continue
    }
    const folders = ((data?.folders ?? []) as any[]).map(folderPath).filter((f): f is string => !!f)
    if (folders.includes(cwd)) return { file, data, folders }
  }

  return undefined
}

function projectFolder(cwd: string): string {
  return cwd.replace(/[^a-zA-Z0-9]/g, '-')
}

function readTranscript(out: string) {
  let customTitle: string | undefined
  let aiTitle: string | undefined
  let context: number | undefined
  let cacheExpiresAt: number | undefined
  for (const line of out.split('\n')) {
    if (!line.trim()) continue
    let o: any
    try {
      o = JSON.parse(line)
    } catch {
      continue
    }
    if (o.type === 'custom-title') customTitle = o.customTitle ?? o.title ?? customTitle
    else if (o.type === 'ai-title') aiTitle = o.aiTitle ?? aiTitle
    else if (context === undefined && o.type === 'assistant' && !o.isSidechain) {
      const u = o.message?.usage
      if (!u) continue
      context =
        (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)
      const only5m =
        (u.cache_creation?.ephemeral_5m_input_tokens ?? 0) > 0 &&
        (u.cache_creation?.ephemeral_1h_input_tokens ?? 0) === 0
      const when = Date.parse(o.timestamp)
      if (!Number.isNaN(when)) cacheExpiresAt = when + (only5m ? 5 : 60) * 60_000
    }
  }

  return { title: customTitle ?? aiTitle, context, cacheExpiresAt }
}

function workingFolder(out: string, worktrees: string[]): string | undefined {
  const count = new Map<string, number>()
  const byLength = [...worktrees].sort((a, b) => b.length - a.length)
  for (const line of out.split('\n')) {
    for (const w of byLength) {
      if (line.includes(`${w}/`) || line.endsWith(w) || line.includes(`${w} `) || line.includes(`${w}"`)) {
        count.set(w, (count.get(w) ?? 0) + 1)
        break
      }
    }
  }
  let best: string | undefined
  let max = 0
  for (const [w, n] of count) if (n > max) [best, max] = [w, n]

  return max >= 5 ? best : undefined
}

function tokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 && n % 1000 === 0 ? 0 : 1)}k`

  return String(n)
}

function num(v: number, digits: number, lang: Lang): string {
  const s = v.toFixed(digits)

  return lang === 'pt' ? s.replace('.', ',') : s
}

function pct(v: number, lang: Lang): string {
  return `${num(v, v < 10 ? 1 : 0, lang)}%`
}

function perPoint(c: Config): number {
  return (c.price ?? 0) / WEEKS_PER_MONTH / 100
}

function money(value: number, c: Config): string {
  return `${c.currency} ${num(value, 2, c.lang)}`
}

function two(n: number): string {
  return String(n).padStart(2, '0')
}

function resetTime(iso: string, now: number, lang: Lang): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  const d = new Date(t)
  const hm = `${two(d.getHours())}:${two(d.getMinutes())}`

  return t - now < 20 * 3_600_000 ? hm : `${TEXT[lang].days[d.getDay()]} ${hm}`
}

function timeLeft(ms: number): string {
  const min = Math.ceil(ms / 60_000)
  if (min < 60) return `${min} min`

  return `${Math.floor(min / 60)} h ${two(min % 60)}`
}

function reading(limits: Limit[], kind: string): number | undefined {
  return limits.find(l => l.kind === kind)?.percentUsed
}

function day(now: number): { month: string; day: string; monthIndex: number } {
  const d = new Date(now)
  const month = `${d.getFullYear()}-${two(d.getMonth() + 1)}`

  return { month, day: `${month}-${two(d.getDate())}`, monthIndex: d.getMonth() }
}

let claudeBin: string | undefined
let running = false
let timer: { cancel: () => void } | undefined

async function config($: any): Promise<Config> {
  const c = (await $.store.get('config')) as Partial<Config> | undefined

  return { ...DEFAULT_CONFIG, ...(c ?? {}) }
}

async function saveThis($: any): Promise<void> {
  const id = await $.session.id()
  const u = await $.session.usage()
  const s: Stored = {
    context: u.context?.tokens,
    window: u.context?.window,
    cacheExpiresAt: u.promptCache?.expiresAt,
    at: await $.clock.now(),
  }
  await $.store.set(`s:${id}`, s)
}

async function markTurnStart($: any): Promise<void> {
  const id = await $.session.id()
  const u = await $.session.usage()
  const s = ((await $.store.get(`c:${id}`)) as Share | undefined) ?? { week: 0, fiveHour: 0 }
  s.lastWeek = reading(u.rateLimits ?? [], 'seven_day')
  s.lastFiveHour = reading(u.rateLimits ?? [], 'five_hour')
  await $.store.set(`c:${id}`, s)
}

async function addShare($: any): Promise<void> {
  const id = await $.session.id()
  const u = await $.session.usage()
  const s = ((await $.store.get(`c:${id}`)) as Share | undefined) ?? { week: 0, fiveHour: 0 }
  const week = reading(u.rateLimits ?? [], 'seven_day')
  const five = reading(u.rateLimits ?? [], 'five_hour')
  if (week !== undefined) {
    if (s.lastWeek !== undefined && week > s.lastWeek) {
      const delta = week - s.lastWeek
      s.week += delta
      const today = day(await $.clock.now())
      const h = ((await $.store.get(`m:${today.month}`)) as MonthHistory | undefined) ?? {
        weekPct: 0,
        days: {},
        sessions: {},
      }
      h.weekPct += delta
      h.days[today.day] = (h.days[today.day] ?? 0) + delta
      h.sessions[id] = (h.sessions[id] ?? 0) + delta
      await $.store.set(`m:${today.month}`, h)
    }
    s.lastWeek = week
  }
  if (five !== undefined) {
    if (s.lastFiveHour !== undefined && five > s.lastFiveHour) s.fiveHour += five - s.lastFiveHour
    s.lastFiveHour = five
  }
  await $.store.set(`c:${id}`, s)
}

async function seedMonth($: any, lang: Lang): Promise<void> {
  const u = await $.session.usage()
  const week = reading(u.rateLimits ?? [], 'seven_day')
  if (week === undefined) return
  const today = day(await $.clock.now())
  const h = ((await $.store.get(`m:${today.month}`)) as MonthHistory | undefined) ?? {
    weekPct: 0,
    days: {},
    sessions: {},
  }
  if (h.seeded) return
  const before = Math.max(0, week - h.weekPct)
  h.weekPct += before
  h.days[TEXT[lang].before] = before
  h.seeded = true
  await $.store.set(`m:${today.month}`, h)
}

async function refresh($: any): Promise<void> {
  if (running) return
  running = true
  const cfg = await config($)
  const t = TEXT[cfg.lang]
  try {
    await saveThis($)
    const now = await $.clock.now()
    const thisId = await $.session.id()
    const usage = await $.session.usage()
    const limits: Limit[] = (usage.rateLimits ?? []).map((l: Limit) => ({
      kind: l.kind,
      percentUsed: l.percentUsed,
      resetsAt: l.resetsAt,
    }))

    if (!claudeBin) {
      const r = await $.process.run(['sh', '-c', FIND_CLAUDE])
      claudeBin = r.stdout.trim().split('\n').pop() || undefined
    }
    if (!claudeBin) {
      await update($, panel, () => ({ limits, sessions: [], updatedAt: now, error: t.noClaude }))
      return
    }

    const list = await $.process.run([claudeBin, 'agents', '--json'], { timeoutMs: 20_000 })
    let agents: Agent[] = []
    try {
      agents = JSON.parse(list.stdout)
    } catch {
      agents = []
    }
    agents = agents.filter(a => a.sessionId && (a.kind ?? 'interactive') === 'interactive')

    const branches = new Map<string, string | undefined>()
    const worktreesOf = new Map<string, string[]>()
    for (const cwd of new Set(agents.map(a => a.cwd))) {
      const w = await $.process.run(['git', '-C', cwd, 'worktree', 'list', '--porcelain'])
      const found: string[] = []
      let current: string | undefined
      for (const l of w.exitCode === 0 ? w.stdout.split('\n') : []) {
        if (l.startsWith('worktree ')) current = l.slice(9)
        else if (l.startsWith('branch ') && current) {
          found.push(current)
          branches.set(current, l.slice(7).replace('refs/heads/', ''))
        }
      }
      worktreesOf.set(cwd, found)
      if (!branches.has(cwd)) {
        const b = await $.process.run(['git', '-C', cwd, 'branch', '--show-current'])
        branches.set(cwd, b.exitCode === 0 ? b.stdout.trim() || undefined : undefined)
      }
    }

    const thisWindow = usage.context?.window
    const thisCwd = await $.session.cwd()
    const workspace = await findWorkspace($, thisCwd)
    const sessions: Session[] = []
    for (const a of agents) {
      const folder = projectFolder(a.cwd)
      const transcript = await $.process.run(['sh', '-c', READ_TRANSCRIPT, 'sh', folder, a.sessionId])
      const read1 = readTranscript(transcript.stdout)
      const paths = await $.process.run(['sh', '-c', READ_PATHS, 'sh', folder, a.sessionId])
      const where = workingFolder(paths.stdout, worktreesOf.get(a.cwd) ?? []) ?? a.cwd
      const stored = (await $.store.get(`s:${a.sessionId}`)) as Stored | undefined
      const fresh = stored && now - stored.at < STORE_FRESH_MS ? stored : undefined
      const share = (await $.store.get(`c:${a.sessionId}`)) as Share | undefined
      sessions.push({
        id: a.sessionId,
        name: a.name,
        title: read1.title ?? a.name,
        status: a.status,
        isThis: a.sessionId === thisId,
        cwd: where,
        isOtherFolder: where !== thisCwd,
        inSourceControl: where !== thisCwd && (workspace?.folders.includes(where) ?? false),
        branch: branches.get(where),
        context: fresh?.context ?? read1.context,
        window: fresh?.window ?? thisWindow,
        weekPct: share?.week,
        fiveHourPct: share?.fiveHour,
        cacheExpiresAt: fresh?.cacheExpiresAt ?? read1.cacheExpiresAt,
        turnExpiresAt: read1.cacheExpiresAt,
      })
    }
    sessions.sort((x, y) => Number(y.isThis) - Number(x.isThis))

    await update($, warming, ids =>
      ids.filter(id => {
        const s = sessions.find(x => x.id === id)
        if (s === undefined || s.status !== 'idle') return false
        const sent = warmSentAt.get(id)
        if (sent === undefined || now - sent > WARM_GIVE_UP_MS) return false
        const due = earliest(s.cacheExpiresAt, s.turnExpiresAt)
        return due === undefined || due - CACHE_MS < sent - 5_000
      }),
    )

    let month: Month | undefined
    if (cfg.price) {
      const today = day(now)
      const h = (await $.store.get(`m:${today.month}`)) as MonthHistory | undefined
      const [year, m] = today.month.split('-').map(Number)
      const prevKey = m === 1 ? `${(year ?? 0) - 1}-12` : `${year}-${two((m ?? 1) - 1)}`
      const prev = (await $.store.get(`m:${prevKey}`)) as MonthHistory | undefined
      const prevIndex = today.monthIndex === 0 ? 11 : today.monthIndex - 1
      month = {
        label: t.months[today.monthIndex] ?? today.month,
        weekPct: h?.weekPct ?? 0,
        todayPct: h?.days[today.day] ?? 0,
        previous: prev ? { label: t.months[prevIndex] ?? prevKey, weekPct: prev.weekPct } : undefined,
      }
    }
    await update($, panel, () => ({ limits, month, sessions, updatedAt: now }))
    await autoTick($, sessions, now)
  } catch (err) {
    const now = await $.clock.now()
    await update($, panel, p => ({
      limits: p?.limits ?? [],
      month: p?.month,
      sessions: p?.sessions ?? [],
      updatedAt: now,
      error: `${t.failed}: ${String(err).slice(0, 160)}`,
    }))
  } finally {
    running = false
  }
}

async function warm($: any, s: Session, kind: 'manual' | 'auto' = 'manual'): Promise<void> {
  const t = TEXT[(await config($)).lang]
  const now = await $.clock.now()
  const by = await $.session.id()
  warmSentAt.set(s.id, now)
  await update($, warming, ids => [...ids.filter(i => i !== s.id), s.id])
  let ok = true
  let reason: string | undefined
  try {
    if (s.isThis) {
      await $.prompt.submit({ text: t.warmMsg })
      $.ui.toast(t.warmingThis)
    } else {
      const r = await $.session.send({ to: { sessionId: s.id }, text: t.warmMsg })
      if (r?.isDelivered === false) {
        ok = false
        reason = String(r.reason)
        $.ui.toast(t.warmFailed(s.title, r.reason))
        await update($, warming, ids => ids.filter(i => i !== s.id))
      } else {
        $.ui.toast(t.warmingOther(s.title))
      }
    }
  } catch (err) {
    ok = false
    reason = String(err).slice(0, 120)
    $.ui.toast(t.warmFailed(s.title, reason))
    await update($, warming, ids => ids.filter(i => i !== s.id))
  }
  await appendStore($, 'warmLog', { at: now, id: s.id, title: s.title, kind, by, ok, reason }, WARM_LOG_MAX)
}

async function sharedAuto($: any): Promise<Record<string, number>> {
  const stored = ((await $.store.get('auto')) as Record<string, number> | undefined) ?? {}
  if (autoMerged) return stored
  autoMerged = true
  const local = await read($, autoWarm)
  const merged = { ...local, ...stored }
  await $.store.set('auto', merged)

  return merged
}

async function changeAuto($: any, fn: (a: Record<string, number>) => Record<string, number>): Promise<void> {
  const next = fn(await sharedAuto($))
  await $.store.set('auto', next)
  await update($, autoWarm, () => next)
}

async function takeTurn($: any, id: string, now: number): Promise<boolean> {
  const me = await $.session.id()
  const key = `autoLock:${id}`
  const lock = (await $.store.get(key)) as { by: string; at: number } | undefined
  if (lock && lock.by !== me && now - lock.at < WARM_GIVE_UP_MS) return false
  await $.store.set(key, { by: me, at: now })
  const mine = (await $.store.get(key)) as { by: string } | undefined

  return mine?.by === me
}

async function autoTick($: any, sessions: Session[], now: number): Promise<void> {
  const auto = await sharedAuto($)
  await update($, autoWarm, () => auto)
  const ids = Object.keys(auto).filter(id => (auto[id] ?? 0) > 0)
  const notes: Record<string, string> = {}
  if (ids.length > 0) {
    const t = TEXT[(await config($)).lang]
    const busy = await read($, warming)
    const me = await $.session.id()
    for (const id of ids) {
      const s = sessions.find(x => x.id === id)
      if (!s) {
        await changeAuto($, a => without(a, id))
        await autoLog($, { at: now, id, by: me, gone: true })
        continue
      }
      const due = earliest(s.cacheExpiresAt, s.turnExpiresAt)
      const left = due !== undefined ? due - now : undefined
      let act = false
      if (s.status !== 'idle') notes[id] = t.autoBusy
      else if (busy.includes(id)) notes[id] = t.autoNow
      else if (left === undefined) notes[id] = t.autoNoDeadline
      else if (left <= 0) notes[id] = t.autoCold
      else if (left > AUTO_BEFORE_MS) notes[id] = t.autoIn(Math.ceil((left - AUTO_BEFORE_MS) / 60_000))
      else act = true
      if (act && !(await takeTurn($, id, now))) {
        act = false
        notes[id] = t.autoNow
      }
      await autoLog($, {
        at: now,
        id,
        by: me,
        status: s.status,
        engine: s.cacheExpiresAt,
        turn: s.turnExpiresAt,
        left,
        act,
      })
      if (!act) continue
      notes[id] = t.autoNow
      const remaining = Math.max(0, ((await sharedAuto($))[id] ?? 1) - 1)
      await changeAuto($, a => ({ ...a, [id]: remaining }))
      await warm($, s, 'auto')
      if (remaining === 0) $.ui.toast(t.autoDone(s.title))
    }
  }
  await update($, autoNote, () => notes)
}

function earliest(...values: (number | undefined)[]): number | undefined {
  const known = values.filter((v): v is number => v !== undefined)

  return known.length > 0 ? Math.min(...known) : undefined
}

async function autoLog($: any, entry: Record<string, unknown>): Promise<void> {
  await appendStore($, 'autoLog', entry, AUTO_LOG_MAX)
}

async function appendStore($: any, key: string, entry: Record<string, unknown>, max: number): Promise<void> {
  const log = ((await $.store.get(key)) as Record<string, unknown>[] | undefined) ?? []
  await $.store.set(key, [...log, entry].slice(-max))
}

function autoLabel(t: { auto: (n: number) => string; autoSpent: string }, left: number | undefined): string {
  if (left === undefined) return `☐ ${t.auto(AUTO_TIMES)}`
  if (left === 0) return `☐ ${t.autoSpent}`

  return `☑ ${t.auto(left)}`
}

function without(a: Record<string, number>, id: string): Record<string, number> {
  const { [id]: _, ...rest } = a
  return rest
}

async function toggleAuto($: any, s: Session): Promise<void> {
  const t = TEXT[(await config($)).lang]
  const auto = await sharedAuto($)
  if ((auto[s.id] ?? 0) > 0) {
    await changeAuto($, a => without(a, s.id))
    $.ui.toast(t.autoOff(s.title))
  } else {
    await changeAuto($, a => ({ ...a, [s.id]: AUTO_TIMES }))
    $.ui.toast(t.autoOn(s.title))
  }
}

async function toggleSourceControl($: any, s: Session): Promise<void> {
  const t = TEXT[(await config($)).lang]
  try {
    if (s.inSourceControl) {
      const ws = await findWorkspace($, await $.session.cwd())
      if (!ws) throw new Error('workspace file not found')
      ws.data.folders = (ws.data.folders as any[]).filter(f => folderPath(f) !== s.cwd)
      const w = await $.process.run(['sh', '-c', 'cat > "$1"', 'sh', ws.file], {
        stdin: `${JSON.stringify(ws.data, null, '\t')}\n`,
      })
      if (w.exitCode !== 0) throw new Error((w.stderr || w.stdout).slice(0, 120))
      $.ui.toast(t.gitRemoved(s.cwd))
    } else {
      const r = await $.process.run(['sh', '-c', 'code --add "$1"', 'sh', s.cwd])
      if (r.exitCode !== 0) throw new Error((r.stderr || r.stdout).slice(0, 120))
      $.ui.toast(t.gitAdded(s.cwd))
    }
  } catch (err) {
    $.ui.toast(t.gitFailed(String(err).slice(0, 120)))
  }
  void refresh($)
}

const OPEN_URL = [
  'url="$1"',
  'if [ -x /mnt/c/Windows/explorer.exe ]; then /mnt/c/Windows/explorer.exe "$url"; exit 0; fi',
  'if [ "$(uname)" = Darwin ]; then exec open "$url"; fi',
  'code --open-url "$url" 2>/dev/null || exec xdg-open "$url"',
].join('\n')

async function openSessionTab($: any, s: Session): Promise<void> {
  const t = TEXT[(await config($)).lang]
  try {
    const url = `vscode://anthropic.claude-code/open?session=${encodeURIComponent(s.id)}`
    const r = await $.process.run(['sh', '-c', OPEN_URL, 'sh', url])
    if (r.exitCode !== 0) throw new Error((r.stderr || r.stdout).slice(0, 120))
  } catch (err) {
    $.ui.toast(t.openFailed(String(err).slice(0, 120)))
  }
}

async function toggleCompact($: any): Promise<void> {
  const next = !((await $.store.get('compact')) === true)
  await $.store.set('compact', next)
  await update($, compact, () => next)
}

async function openPanel($: any): Promise<void> {
  const t = TEXT[(await config($)).lang]
  await $.ui.open({ id: PANE, title: t.title })
  void refresh($)
}

function parseTokens(v: string): number | undefined {
  const m = /^(\d+(?:[.,]\d+)?)\s*([kKmM]?)$/.exec(v.trim())
  if (!m) return undefined
  const n = Number((m[1] ?? '').replace(',', '.'))
  const unit = (m[2] ?? '').toLowerCase()

  return Math.round(n * (unit === 'm' ? 1_000_000 : unit === 'k' ? 1_000 : 1))
}

async function configure($: any, args: string): Promise<string> {
  const c = await config($)
  const hadPrice = c.price !== undefined
  for (const part of args.split(/\s+/).filter(Boolean)) {
    const [k, ...rest] = part.split('=')
    const v = rest.join('=')
    if (k === 'lang' && (v === 'en' || v === 'pt')) c.lang = v
    else if (k === 'price') {
      const n = Number(v.replace(',', '.'))
      c.price = Number.isFinite(n) && n > 0 ? n : undefined
    } else if (k === 'currency' && v) c.currency = v
    else if (k === 'context') c.contextLimit = parseTokens(v) ?? c.contextLimit
  }
  await $.store.set('config', c)
  if (!hadPrice && c.price) await seedMonth($, c.lang)
  void refresh($)

  return [
    `lang=${c.lang} price=${c.price ?? '-'} currency=${c.currency} context=${tokens(c.contextLimit)}`,
    'Usage: /johnny-cache-config lang=en|pt price=20 currency=$ context=250k',
  ].join('\n')
}

function bar(Box: any, Text: any, key: string, fraction: number, label: string, color: string) {
  const v = Math.min(1, Math.max(0, fraction))
  const insideFill = v >= 0.5

  return (
    <Box key={key} flexDirection="row" width="100%" borderStyle="single" borderColor={COLOR_BAR_BORDER}>
      <Box flexGrow={1} flexDirection="row" minWidth={0}>
        <Box width={`${Math.round(v * 100)}%`} flexShrink={0} overflow="hidden" backgroundColor={color}>
          {insideFill && (
            <Text color="#ffffff" wrap="truncate-end">
              {label}
            </Text>
          )}
        </Box>
        <Box flexGrow={1} minWidth={0} overflow="hidden" backgroundColor={COLOR_TRACK}>
          {!insideFill && <Text wrap="truncate-end">{` ${label}`}</Text>}
        </Box>
      </Box>
    </Box>
  )
}

const LINE = '━'.repeat(300)
const BLANK = ' '.repeat(300)
const HALF = '▀'.repeat(300)

const BAR_PX = 6

function svgBars(top: number, topColor: string, bottom: number, bottomColor: string): string {
  const a = Math.round(Math.min(1, Math.max(0, top)) * 1000)
  const b = Math.round(Math.min(1, Math.max(0, bottom)) * 1000)
  const rect = (x: number, y: number, w: number, c: string) =>
    w > 0 ? `<rect x="${x}" y="${y}" width="${w}" height="${BAR_PX}" rx="3" fill="${c}"/>` : ''

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${BAR_PX * 2}" viewBox="0 0 1000 ${BAR_PX * 2}" preserveAspectRatio="none">`,
    rect(0, 0, 1000, COLOR_TRACK),
    rect(0, BAR_PX, 1000, COLOR_TRACK),
    rect(0, 0, a, topColor),
    rect(0, BAR_PX, b, bottomColor),
    '</svg>',
  ].join('')
}

function doubleBar(Box: any, Text: any, key: string, top: number, topColor: string, bottom: number, bottomColor: string) {
  const a = Math.min(1, Math.max(0, top))
  const b = Math.min(1, Math.max(0, bottom))
  const cuts = [...new Set([0, a, b, 1].map(x => Math.round(x * 100)))].sort((x, y) => x - y)
  const parts = cuts.slice(1).map((end, i) => {
    const start = cuts[i] ?? 0
    const mid = (start + end) / 200

    return { start, end, fg: mid < a ? topColor : COLOR_TRACK, bg: mid < b ? bottomColor : COLOR_TRACK }
  })

  return (
    <Box key={key} flexDirection="row" width="100%">
      {parts.map((part, i) => (
        <Box key={`${key}-${i}`} width={`${part.end - part.start}%`} flexShrink={0} overflow="hidden">
          <Text color={part.fg} backgroundColor={part.bg} wrap="clip">
            {HALF}
          </Text>
        </Box>
      ))}
    </Box>
  )
}

function plainBar(Box: any, Text: any, key: string, fraction: number, color: string) {
  const v = Math.min(1, Math.max(0, fraction))

  return (
    <Box key={key} flexDirection="row" width="100%">
      <Box width={`${Math.round(v * 100)}%`} flexShrink={0} overflow="hidden" backgroundColor={color}>
        <Text wrap="clip">{BLANK}</Text>
      </Box>
      <Box flexGrow={1} minWidth={0} overflow="hidden" backgroundColor={COLOR_TRACK}>
        <Text wrap="clip">{BLANK}</Text>
      </Box>
    </Box>
  )
}

function thinBar(Box: any, Text: any, key: string, fraction: number, color: string) {
  const v = Math.min(1, Math.max(0, fraction))

  return (
    <Box key={key} flexDirection="row" width="100%">
      <Box width={`${Math.round(v * 100)}%`} flexShrink={0} overflow="hidden">
        <Text color={color} wrap="clip">
          {LINE}
        </Text>
      </Box>
      <Box flexGrow={1} minWidth={0} overflow="hidden">
        <Text color={COLOR_TRACK} wrap="clip">
          {LINE}
        </Text>
      </Box>
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const cfg = await config($)
    const t = TEXT[cfg.lang]
    await $.command.register({ name: 'johnny-cache', description: t.cmdOpen })
    await $.command.register({ name: 'johnny-cache-config', description: t.cmdConfig })
    const stored = (await $.store.get('compact')) === true
    await update($, compact, () => stored)
    void $.ui.open({ id: PANE, title: t.title })
    timer?.cancel()
    timer = $.clock.every(REFRESH_MS, () => void refresh($))
    void refresh($)

    return next(e)
  })

  on('command.run', { command: 'johnny-cache' }, async $ => {
    await openPanel($)

    return { text: TEXT[(await config($)).lang].opened }
  })

  on('command.run', { command: 'johnny-cache-config' }, async ($, e) => ({
    text: await configure($, e.args),
  }))

  on('prompt.submit', async ($, e, next) => {
    try {
      await markTurnStart($)
    } catch {}

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const r = await next(e)
    void saveThis($)
    if (e.changed.includes('rateLimits')) void addShare($)

    return r
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const table: any = $.ui.resolve(e)
    const { Box, Text, Button, Progress } = table
    const Svg = table.Svg
    const p = await read($, panel)
    const warm1 = await read($, warming)
    const auto1 = await read($, autoWarm)
    const note1 = await read($, autoNote)
    const now = await $.clock.now()
    const cfg = await config($)
    const t = TEXT[cfg.lang]
    const unit = perPoint(cfg)

    if (!p) return <Text dimColor>{t.loading}</Text>

    const isCompact = await read($, compact)
    const toggle = (
      <Box flexDirection="row" justifyContent="flex-end">
        <Button
          key="toggle-view"
          label={isCompact ? t.fullView : t.compactView}
          onPress={() => toggleCompact($)}
        />
      </Box>
    )

    if (isCompact) {
      return (
        <Box flexDirection="column">
          {toggle}
          {p.limits.length === 0 && (
            <Text dimColor wrap="truncate-end">
              {t.limitsLater}
            </Text>
          )}
          {p.limits.map(l => (
            <Progress
              key={`c-limit-${l.kind}`}
              label={l.kind === 'five_hour' ? '5h' : l.kind === 'seven_day' ? t.week : l.kind}
              value={l.percentUsed}
              max={100}
              valueText={`${Math.round(l.percentUsed)}%${l.resetsAt ? ` · ${resetTime(l.resetsAt, now, cfg.lang)}` : ''}`}
              color={l.percentUsed >= 80 ? COLOR_HOT : COLOR_BAR}
            />
          ))}
          {p.month && cfg.price && (
            <Progress
              key="c-money"
              label={cfg.currency}
              value={p.month.weekPct * unit}
              max={cfg.price}
              valueText={`${money(p.month.weekPct * unit, cfg)} / ${money(cfg.price, cfg)}`}
              color={COLOR_MONEY}
            />
          )}
          {p.error && (
            <Text color="error" wrap="truncate-end">
              {p.error}
            </Text>
          )}
          <Box marginTop={1} flexDirection="column">
            {p.sessions.map(s => {
              const left = s.cacheExpiresAt !== undefined ? s.cacheExpiresAt - now : undefined
              const isWarm = left !== undefined && left > 0
              const isWarming = warm1.includes(s.id)
              const over = s.context !== undefined && s.context > cfg.contextLimit
              const ctxPct =
                s.context !== undefined && s.window ? Math.round((s.context / s.window) * 100) : undefined
              const cache =
                s.status === 'busy'
                  ? t.working
                  : isWarming
                    ? t.warmingUp
                    : isWarm
                      ? `${Math.ceil((left ?? 0) / 60_000)}m`
                      : t.coldShort
              const showWarm = s.status === 'idle' && isWarm && !isWarming
              const dot = s.status === 'busy' ? '●' : '○'
              const border = s.isThis ? COLOR_THIS : s.status !== 'idle' ? 'success' : isWarm ? 'subtle' : 'inactive'

              return (
                <Box
                  key={`row-${s.id}`}
                  flexDirection="column"
                  borderStyle="round"
                  borderColor={border}
                  borderDimColor={!s.isThis && s.status === 'idle' && !isWarm}
                  paddingX={1}
                  marginBottom={1}
                >
                  <Text wrap="truncate-end" bold={s.isThis}>
                    {s.title}
                  </Text>
                  {Svg ? (
                    <Box key={`c-bars-${s.id}`} marginY={0}>
                      <Svg
                        alt={`${s.title}: context and cache`}
                        height={BAR_PX * 2}
                        source={svgBars(
                          s.context !== undefined ? s.context / (s.window ?? Math.max(s.context, 1)) : 0,
                          over ? COLOR_HOT : s.isThis ? COLOR_THIS : COLOR_BAR,
                          isWarm ? 1 - (left ?? 0) / CACHE_MS : 1,
                          isWarm ? COLOR_CACHE : COLOR_CACHE_COLD,
                        )}
                      />
                    </Box>
                  ) : doubleBar(
                    Box,
                    Text,
                    `c-bars-${s.id}`,
                    s.context !== undefined ? s.context / (s.window ?? Math.max(s.context, 1)) : 0,
                    over ? COLOR_HOT : s.isThis ? COLOR_THIS : COLOR_BAR,
                    isWarm ? 1 - (left ?? 0) / CACHE_MS : 1,
                    isWarm ? COLOR_CACHE : COLOR_CACHE_COLD,
                  )}
                  {
                    <Box flexDirection="row" columnGap={1} marginTop={1}>
                      {!s.isThis && (
                        <Button
                          key={`c-open-${s.id}`}
                          label="↗"
                          variant="secondary"
                          onPress={() => openSessionTab($, s)}
                        />
                      )}
                      {s.isOtherFolder && (
                        <Button
                          key={`c-git-${s.id}`}
                          label={t.git}
                          variant={s.inSourceControl ? 'primary' : 'secondary'}
                          onPress={() => toggleSourceControl($, s)}
                        />
                      )}
                      {showWarm && <Button key={`warm-${s.id}`} label="↻" onPress={() => warm($, s)} />}
                      <Button
                        key={`auto-${s.id}`}
                        label={autoLabel(t, auto1[s.id])}
                        variant={(auto1[s.id] ?? 0) > 0 ? 'primary' : 'secondary'}
                        onPress={() => toggleAuto($, s)}
                      />
                    </Box>
                  }
                  {(auto1[s.id] ?? 0) > 0 && note1[s.id] && (
                    <Text dimColor wrap="truncate-end">
                      {note1[s.id]}
                    </Text>
                  )}
                </Box>
              )
            })}
          </Box>
        </Box>
      )
    }

    return (
      <Box flexDirection="column">
        {toggle}
        <Box flexDirection="column" marginBottom={1}>
          {p.limits.length === 0 && (
            <Text dimColor wrap="truncate-end">
              {t.limitsLater}
            </Text>
          )}
          {p.limits.map(l =>
            bar(
              Box,
              Text,
              `limit-${l.kind}`,
              l.percentUsed / 100,
              `${Math.round(l.percentUsed)}% - ${l.kind === 'five_hour' ? '(5h) ' : ''}${l.resetsAt ? resetTime(l.resetsAt, now, cfg.lang) : l.kind}`,
              l.percentUsed >= 80 ? COLOR_HOT : COLOR_BAR,
            ),
          )}
          {p.month &&
            cfg.price &&
            bar(
              Box,
              Text,
              'money-month',
              (p.month.weekPct * unit) / cfg.price,
              `${money(p.month.weekPct * unit, cfg)} / ${money(cfg.price, cfg)} (${t.today} ${money(p.month.todayPct * unit, cfg)})`,
              COLOR_MONEY,
            )}
          {p.month?.previous && cfg.price && (
            <Text dimColor wrap="truncate-end">
              {`${p.month.previous.label}: ${t.used} ${money(p.month.previous.weekPct * unit, cfg)} ${t.of} ${money(cfg.price, cfg)} · ${t.unused} ${money(Math.max(0, cfg.price - p.month.previous.weekPct * unit), cfg)}`}
            </Text>
          )}
        </Box>

        {p.error && (
          <Text color="error" wrap="truncate-end">
            {p.error}
          </Text>
        )}

        {p.sessions.map(s => {
          const left = s.cacheExpiresAt !== undefined ? s.cacheExpiresAt - now : undefined
          const isWarm = left !== undefined && left > 0
          const isWarming = warm1.includes(s.id)
          let cache: string
          if (s.status === 'busy') cache = t.working
          else if (s.status === 'waiting') cache = t.waiting
          else if (isWarming) cache = t.warmingUp
          else if (isWarm) cache = t.coolsIn(timeLeft(left))
          else cache = t.cold
          const showWarm = s.status === 'idle' && isWarm && !isWarming

          const border = s.isThis ? COLOR_THIS : s.status !== 'idle' ? 'success' : isWarm ? 'subtle' : 'inactive'
          const over = s.context !== undefined && s.context > cfg.contextLimit
          const share =
            s.weekPct !== undefined
              ? `≈ ${cfg.price ? `${money(s.weekPct * unit, cfg)} · ` : ''}${pct(s.weekPct, cfg.lang)} ${t.ofWeek} · ${pct(s.fiveHourPct ?? 0, cfg.lang)} ${t.of5h}`
              : t.noValue

          return (
            <Box
              flexDirection="column"
              borderStyle="round"
              borderColor={border}
              borderDimColor={!s.isThis && s.status === 'idle' && !isWarm}
              paddingX={1}
              marginBottom={1}
            >
              <Text wrap="truncate-end">
                <Text bold>{s.title}</Text>
                <Text dimColor>
                  {' · '}
                  {s.name.replace(/^.*-/, '')}
                  {s.isThis ? ` · ${t.thisSession}` : ''}
                  {s.isOtherFolder ? ` · ${s.cwd.split('/').pop()}` : ''}
                  {s.branch ? ` · ${s.branch}` : ''}
                </Text>
              </Text>
              {s.context !== undefined &&
                bar(
                  Box,
                  Text,
                  `context-${s.id}`,
                  s.context / (s.window ?? Math.max(s.context, 1)),
                  `${over ? `${t.openNew} · ` : `${t.context} `}${s.window ? `${tokens(s.context)} / ${tokens(s.window)}` : tokens(s.context)}`,
                  over ? COLOR_HOT : COLOR_BAR,
                )}
              {thinBar(
                  Box,
                  Text,
                  `cache-${s.id}`,
                  isWarm ? 1 - (left ?? 0) / CACHE_MS : 1,
                  isWarm ? COLOR_CACHE : COLOR_CACHE_COLD,
                )}
              <Text wrap="truncate-end" dimColor>
                {share}
              </Text>
              <Box>
                <Box flexGrow={1}>
                  <Text wrap="truncate-end">{cache}</Text>
                </Box>
                {!s.isThis && (
                  <Button
                    key={`open-${s.id}`}
                    label={t.open}
                    variant="secondary"
                    onPress={() => openSessionTab($, s)}
                  />
                )}
                {s.isOtherFolder && (
                  <Button
                    key={`git-${s.id}`}
                    label={t.git}
                    variant={s.inSourceControl ? 'primary' : 'secondary'}
                    onPress={() => toggleSourceControl($, s)}
                  />
                )}
                {showWarm && <Button key={`warm-${s.id}`} label={t.warm} onPress={() => warm($, s)} />}
                <Button
                  key={`auto-${s.id}`}
                  label={autoLabel(t, auto1[s.id])}
                  variant={(auto1[s.id] ?? 0) > 0 ? 'primary' : 'secondary'}
                  onPress={() => toggleAuto($, s)}
                />
              </Box>
              {(auto1[s.id] ?? 0) > 0 && note1[s.id] && (
                <Text dimColor wrap="truncate-end">
                  {note1[s.id]}
                </Text>
              )}
            </Box>
          )
        })}

        <Text dimColor italic wrap="truncate-end">
          {t.footer}
        </Text>
      </Box>
    )
  })
}
