/**
 * Temporary in-memory student signatures for the current SPA session.
 * NOT persisted to localStorage/sessionStorage/IndexedDB/backend.
 *
 * The signature is captured before submission and kept only long enough for
 * the permit PDF to be generated. It is cleared after PDF generation, on
 * logout, or when the page is refreshed (module reload).
 */
const store = new Map<string, string>()

export function setTempStudentSignature(
  referenceNumber: string,
  dataUrl: string,
): void {
  store.set(referenceNumber, dataUrl)
}

export function getTempStudentSignature(
  referenceNumber: string,
): string | undefined {
  return store.get(referenceNumber)
}

export function clearTempStudentSignature(referenceNumber: string): void {
  store.delete(referenceNumber)
}

export function clearAllTempStudentSignatures(): void {
  store.clear()
}
