/**
 * Temporary in-memory approval signatures for the current SPA session.
 * NOT persisted to localStorage/sessionStorage/IndexedDB/backend.
 * Cleared on PDF generation, explicit clear, or page refresh (module reload).
 */
const store = new Map<string, string>()

function key(referenceNumber: string, slotKey: string): string {
  return `${referenceNumber}::${slotKey}`
}

export function setTempApprovalSignature(
  referenceNumber: string,
  slotKey: string,
  dataUrl: string,
): void {
  store.set(key(referenceNumber, slotKey), dataUrl)
}

export function getTempApprovalSignature(
  referenceNumber: string,
  slotKey: string,
): string | undefined {
  return store.get(key(referenceNumber, slotKey))
}

export function getTempApprovalSignaturesForRequest(
  referenceNumber: string,
): Record<string, string> {
  const prefix = `${referenceNumber}::`
  const result: Record<string, string> = {}
  for (const [k, v] of store.entries()) {
    if (k.startsWith(prefix)) {
      result[k.slice(prefix.length)] = v
    }
  }
  return result
}

export function clearTempApprovalSignaturesForRequest(
  referenceNumber: string,
): void {
  const prefix = `${referenceNumber}::`
  for (const k of Array.from(store.keys())) {
    if (k.startsWith(prefix)) store.delete(k)
  }
}

export function clearAllTempApprovalSignatures(): void {
  store.clear()
}
