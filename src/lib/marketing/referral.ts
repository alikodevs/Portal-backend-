const storageKey = "platform-referral";
let inMemory: string | undefined;

export function captureReferral(search: string) {
  const value = new URLSearchParams(search).get("ref")?.trim().toUpperCase();
  if (!value || !/^[A-Z0-9_-]{1,32}$/.test(value)) return;
  inMemory = value;
  try { sessionStorage.setItem(storageKey, value); } catch { /* Storage is optional. */ }
}

export function currentReferral() {
  try { return inMemory ?? sessionStorage.getItem(storageKey) ?? undefined; }
  catch { return inMemory; }
}

export function clearReferral() {
  inMemory = undefined;
  try { sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
}
