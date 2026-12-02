// Safe localStorage helpers. localStorage can throw (private mode, storage full, blocked
// cookies), so every access is wrapped in try/catch and failures are ignored.

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore: the setting just won't be remembered.
  }
}
