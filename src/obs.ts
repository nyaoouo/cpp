import { type Atom, atom, type createStore } from 'jotai'
import { useEffect } from 'react'
import { gt } from './pkg/gt'

// OBS build (`vite build --mode obs`): Closure++ served by the local server under BASE_URL.
// Code behind `OBS` runs only in that build; the path helpers, randomUUID and writeClipboard serve both.

export const OBS = import.meta.env.VITE_OBS === '1'

/** `/` in the default build, `/cpp/` in the OBS one */
export const BASE_URL: string = import.meta.env.BASE_URL

/** A root path of the app (`/`, `/arknights/x`, `/favicon.png`) under BASE_URL */
export function appPath(path: string): string {
  return BASE_URL.replace(/\/$/, '') + path
}

/** location.pathname with BASE_URL stripped, so routing sees `/{game}/{profile}` */
export function appPathname(pathname: string = location.pathname, base: string = BASE_URL): string {
  const root = base.replace(/\/$/, '')
  if (!root) return pathname
  if (pathname === root) return '/'
  return pathname.startsWith(root + '/') ? pathname.slice(root.length) : pathname
}

export function obsDataRoot(): string {
  return location.origin + BASE_URL + 'obs/data'
}

const TOKEN_KEY = 'obs_u8_token'

/** Stores a non-empty `u8_token` from the URL for this profile, else returns the stored one; null when neither. */
export function captureObsToken(storagePrefix: string, search: string = location.search): string | null {
  const key = storagePrefix + TOKEN_KEY
  const fromUrl = new URLSearchParams(search).get('u8_token')
  if (fromUrl) {
    localStorage.setItem(key, fromUrl)
    return fromUrl
  }
  return localStorage.getItem(key) || null
}

export function getObsToken(storagePrefix: string): string | null {
  return localStorage.getItem(storagePrefix + TOKEN_KEY) || null
}

export function obsPenguinUrl(server: string): string {
  return BASE_URL + 'obs/penguin-matrix?server=' + server
}

export function obsPlayerUrl(token: string): string {
  return BASE_URL + 'obs/player?u8_token=' + encodeURIComponent(token)
}

/** Rejects instead of throwing where `navigator.clipboard` is missing (plain http) */
export function writeClipboard(text: string): Promise<void> {
  return navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'))
}

/** crypto.randomUUID needs a secure context; plain http on the LAN has none */
export function randomUUID(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function obsPlayerStagesUrl(token: string): string {
  return BASE_URL + 'obs/player-stages?u8_token=' + encodeURIComponent(token)
}

export type ObsStageSet = 'player' | 'server'

/** The body of `GET obs/player-stages`: matrix-id lists over the stage set plus the fixed CE and AP-5 stages */
export interface ObsStages {
  playable: string[]
  unplayable: string[]
}

export const OBS_STAGE_SET_KEY = 'obsStageSet'

/** The mode lives in the profile's game preference (`preferenceAtoms.gameAtom`), so changing it re-plans */
export function obsStageSetOf(game: Record<string, any>): ObsStageSet {
  return game[OBS_STAGE_SET_KEY] === 'player' ? 'player' : 'server'
}

const isStringArray = (x: unknown): x is string[] => Array.isArray(x) && x.every((y) => typeof y === 'string')

export function parseObsStages(body: unknown): ObsStages | null {
  const { playable, unplayable } = (body ?? {}) as Record<string, unknown>
  return isStringArray(playable) && isStringArray(unplayable) ? { playable, unplayable } : null
}

/**
 * The stage ids the planner may not use: the user's list, plus in mode `player` the cpp ids of `unplayable` (a trailing
 * `_perm` removed). Without a `playable` the mode is unavailable and the list comes back as it is. Never mutates.
 */
export function obsForbiddenStageIds(
  userList: string[],
  mode: ObsStageSet,
  stages: ObsStages | undefined,
): { ids: string[]; available: boolean } {
  const available = !!stages && stages.playable.length > 0
  if (mode !== 'player' || !stages || !available) return { ids: userList, available }
  const ids = [...userList]
  const seen = new Set(ids)
  for (const matrixId of stages.unplayable) {
    const id = matrixId.endsWith('_perm') ? matrixId.slice(0, -'_perm'.length) : matrixId
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return { ids, available }
}

export type ObsStagesState =
  | { phase: 'idle' }
  | { phase: 'noToken' }
  | { phase: 'loading'; stages?: ObsStages }
  | { phase: 'ready'; stages: ObsStages }
  | { phase: 'failed'; message: string }

export const obsStagesAtom = atom<ObsStagesState>({ phase: 'idle' })

export function obsStagesOf(state: ObsStagesState): ObsStages | undefined {
  return state.phase === 'ready' || state.phase === 'loading' ? state.stages : undefined
}

/** What the planner is told is forbidden right now: the user's list, extended in mode `player` */
export function obsForbiddenFor(cpp: {
  store: ReturnType<typeof createStore>
  preferenceAtoms: { forbiddenStageIdsAtom: Atom<string[]>; gameAtom: Atom<Record<string, any>> }
}): string[] {
  const { store, preferenceAtoms } = cpp
  return obsForbiddenStageIds(
    store.get(preferenceAtoms.forbiddenStageIdsAtom),
    obsStageSetOf(store.get(preferenceAtoms.gameAtom)),
    obsStagesOf(store.get(obsStagesAtom)),
  ).ids
}

let refreshSeq = 0

/** Fetches the token's stage lists into `obsStagesAtom`; a newer call wins over an older one still in flight */
export async function refreshObsStages(store: ReturnType<typeof createStore>, storagePrefix: string) {
  const token = getObsToken(storagePrefix)
  if (!token) {
    store.set(obsStagesAtom, { phase: 'noToken' })
    return
  }
  const seq = ++refreshSeq
  store.set(obsStagesAtom, { phase: 'loading', stages: obsStagesOf(store.get(obsStagesAtom)) })
  try {
    const res = await fetch(obsPlayerStagesUrl(token))
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      throw new Error(typeof body?.detail === 'string' ? body.detail : `${res.status} ${res.statusText}`)
    }
    const stages = parseObsStages(await res.json())
    if (!stages) throw new Error(gt.gettext('服务器返回的关卡列表无法识别'))
    if (seq === refreshSeq) store.set(obsStagesAtom, { phase: 'ready', stages })
  } catch (e) {
    console.error(e)
    if (seq === refreshSeq)
      store.set(obsStagesAtom, { phase: 'failed', message: e instanceof Error ? e.message : String(e) })
  }
}

/** Loads the stage lists once per page, at boot, in obs mode */
export function useObsStagesLoader(store: ReturnType<typeof createStore>, storagePrefix: string) {
  useEffect(() => {
    if (OBS && store.get(obsStagesAtom).phase === 'idle') void refreshObsStages(store, storagePrefix)
  }, [store, storagePrefix])
}
