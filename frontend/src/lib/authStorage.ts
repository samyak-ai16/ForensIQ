const STORAGE_KEY = 'forensiq_access_token';

// Primary in-memory token store; sessionStorage provides a tab-scoped refresh fallback.
let memoryToken: string | null = null;

export function getAccessToken(): string | null {
  if (memoryToken) {
    return memoryToken;
  }
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored) {
      memoryToken = stored;
      return stored;
    }
  } catch {
    // Ignore storage access failures in restricted browser contexts.
  }
  return null;
}

export function setAccessToken(token: string): void {
  memoryToken = token;
  try {
    sessionStorage.setItem(STORAGE_KEY, token);
  } catch {
    // Fallback remains in memory if sessionStorage is unavailable.
  }
}

export function clearAccessToken(): void {
  memoryToken = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors.
  }
}
