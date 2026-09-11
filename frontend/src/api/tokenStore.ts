// Access tokens live in memory only (never localStorage) so they can't be lifted
// by an XSS payload reading storage. The refresh token is a separate httpOnly
// cookie the browser attaches automatically; JS never sees it.
let accessToken: string | null = null;
let onAuthFailure: (() => void) | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function setOnAuthFailure(callback: (() => void) | null): void {
  onAuthFailure = callback;
}

export function notifyAuthFailure(): void {
  onAuthFailure?.();
}
