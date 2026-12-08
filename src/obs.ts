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
