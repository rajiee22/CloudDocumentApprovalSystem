export type AppRole = "STUDENT" | "PROFESSOR" | "ADVISER" | "CHAIRPERSON" | "DEAN" | "REGISTRAR" | "ADMIN" | "WITHDRAW_CONTROLLER" | "WITHDRAW_PROFESSOR" | "ADD_CONTROLLER" | "CLOSED_SUBJECT_INSTRUCTOR"

export type Role = "student" | "approver"
export type Page = "login" | "dashboard" | "new" | "revisionChooser" | "form" | "requests" | "processed" | "detail" | "review" | "notifications" | "settings"
export type Status = "Pending" | "Approved" | "Rejected" | "Returned for Revision" | "Completed"
export type RequestFilter = "All" | Status | "Returned / Rejected"
export type LoadRevisionSubtype =
  | "adding"
  | "withdrawal"
  | "withdraw_all"
  | "legacy"

export type SubjectRow = {
  course: string
  title: string
  units: string
  closed?: boolean
}

export type PermitApprovalRecord = {
  key: string
  printedName: string
  status: string
  approvedAt: string | null
  signatureDataUrl: string | null
}

export type LoadRevisionPermit = {
  revisionType: LoadRevisionSubtype
  term: "1st Semester" | "2nd Semester" | "Summer Term"
  schoolYear: string
  familyName: string
  givenName: string
  middleName: string
  studentId: string
  permitDate: string
  college: string
  department: string
  courseYear: string
  professor: string
  professorUserId: string | null
  collegeDean: string
  departmentChairperson: string
  withdraw: SubjectRow[]
  add: SubjectRow[]
  loadBeforeUnits: string
  loadBeforeHours: string
  loadAfterUnits: string
  loadAfterHours: string
  conflict: boolean
  dissolved: boolean
  otherReason: string
  /** Printed name shown under the Part 7 signature. */
  studentSignature: string
  /**
   * Temporary student e-signature image. Kept only in memory for the current
   * submission/PDF-generation flow; never sent to the backend.
   */
  studentSignatureDataUrl?: string | null
  signatures: Record<string, string>
}

export interface StudentDashboardData {
  stats: {
    total: number
    pending: number
    approved: number
    returned: number
    rejected: number
    completed: number
  }
  recentRequests: RequestItem[]
  activeRequest: RequestItem | null
}

export type RequestItem = {
  id: string
  type: string
  student: string
  date: string
  stage: string
  status: Status
  reason?: string
  permit?: LoadRevisionPermit
}
