import { defaultPermit } from "../data/initialData"
import type {
  ApprovalHistoryItem,
  LoadRevisionDetails,
  RequestDetail,
  WorkflowProgress,
  WorkflowStep,
} from "./requests"
import type {
  LoadRevisionPermit,
  LoadRevisionSubtype,
  PermitApprovalRecord,
} from "../types"

export function getLoadRevisionSubtype(
  details: Pick<LoadRevisionDetails, "revision_type" | "subjects">,
): LoadRevisionSubtype {
  if (details.revision_type) return details.revision_type

  const hasWithdrawals = details.subjects.some(
    (subject) => subject.revision_action === "WITHDRAW",
  )
  const hasAdditions = details.subjects.some(
    (subject) => subject.revision_action === "ADD",
  )

  if (hasWithdrawals && hasAdditions) return "legacy"
  if (hasWithdrawals) return "withdrawal"
  if (hasAdditions) return "adding"
  return "legacy"
}

export function getLoadRevisionSubtypeLabel(
  subtype: LoadRevisionSubtype,
): string {
  switch (subtype) {
    case "adding":
      return "Adding of Subjects"
    case "withdrawal":
      return "Withdrawal of Subjects"
    case "withdraw_all":
      return "Withdrawal of All Enrolled Subjects"
    case "legacy":
      return "Existing combined request"
  }
}

export function getLoadRevisionSubtypeWindow(
  subtype: LoadRevisionSubtype,
): string {
  if (subtype === "adding") return "Allowed during Weeks 2–3."
  if (subtype === "legacy") return "Previously submitted combined format."
  return "Allowed until Midterms."
}

export function toLoadRevisionSubmission(permit: LoadRevisionPermit) {
  const isLegacy = permit.revisionType === "legacy"
  const includesWithdrawals =
    isLegacy || permit.revisionType === "withdrawal"
  const includesAdditions = isLegacy || permit.revisionType === "adding"

  return {
    revisionType: isLegacy ? undefined : permit.revisionType,
    term: permit.term,
    schoolYear: permit.schoolYear,
    permitDate: permit.permitDate,
    professor: permit.professor,
    professorUserId: permit.professorUserId,
    collegeDean: permit.collegeDean,
    departmentChairperson: permit.departmentChairperson,
    withdraw: includesWithdrawals
      ? permit.withdraw.map((subject) => ({
          course: subject.course,
          title: subject.title,
          units: Number(subject.units),
          closed: false,
        }))
      : [],
    add: includesAdditions
      ? permit.add.map((subject) => ({
          course: subject.course,
          title: subject.title,
          units: Number(subject.units),
          closed: Boolean(subject.closed),
        }))
      : [],
    loadBeforeUnits: Number(permit.loadBeforeUnits),
    loadBeforeHours: Number(permit.loadBeforeHours),
    loadAfterUnits: Number(permit.loadAfterUnits),
    loadAfterHours: Number(permit.loadAfterHours),
    conflict: permit.conflict,
    dissolved: permit.dissolved,
    otherReason: permit.otherReason,
  }
}

export function workflowSlot(step: WorkflowStep): string | null {
  const text = `${step.roleCode ?? ""} ${step.roleName} ${step.stepName}`

  const numberedSlots: Array<[RegExp, string]> = [
    [/withdraw[\s_]+controller\s*(\d+)/i, "Withdraw Controller"],
    [/withdraw[\s_]+professor\s*(\d+)/i, "Withdraw Professor"],
    [/add[\s_]+controller\s*(\d+)/i, "Add Controller"],
    [/closed[\s_]+subject[\s_]+instructor\s*(\d+)/i, "Closed Instructor"],
    [/closed[\s_]+instructor\s*(\d+)/i, "Closed Instructor"],
  ]

  for (const [pattern, label] of numberedSlots) {
    const match = pattern.exec(text)
    if (match) return `${label} ${match[1]}`
  }

  if (/adviser/i.test(text)) return "Adviser"
  if (/chairperson/i.test(text)) return "Chairperson"
  if (/dean/i.test(text)) return "Dean"
  if (/registrar/i.test(text)) return "Registrar"
  if (/professor/i.test(text)) return "Professor"

  return null
}

export function mapApprovalHistoryToSignatures(
  history: ApprovalHistoryItem[],
): Record<string, string> {
  const signatures: Record<string, string> = {}

  for (const item of history) {
    if (item.action === "Approved" && item.actorName && item.actorRole) {
      signatures[item.actorRole] = item.actorName
    }
  }

  return signatures
}

export function mapWorkflowToPdfApprovals(
  progress: WorkflowProgress | null,
): PermitApprovalRecord[] {
  const approvals: PermitApprovalRecord[] = []

  for (const step of progress?.workflowSteps ?? []) {
    const key = workflowSlot(step)

    if (!key) continue

    for (const approver of step.approvers) {
      const printedName = approver.name?.trim()
      if (!printedName) continue

      const isApproved = approver.status === "Approved"

      approvals.push({
        key,
        printedName,
        status: approver.status,
        approvedAt: isApproved ? approver.actedAt : null,
        signatureDataUrl: isApproved ? approver.signatureDataUrl : null,
      })
    }
  }

  return approvals
}

export function mapLoadRevisionToPermit(
  details: LoadRevisionDetails,
  student: RequestDetail["student"],
): LoadRevisionPermit {
  const revisionType = getLoadRevisionSubtype(details)

  return {
    ...defaultPermit,
    revisionType,
    term: details.academic_term as LoadRevisionPermit["term"],
    schoolYear: details.school_year,
    familyName: details.family_name || student.familyName || "",
    givenName: details.given_name || student.givenName || "",
    middleName: details.middle_name ?? student.middleName ?? "",
    studentId: details.student_number || student.studentNumber || "",
    permitDate: details.permit_date?.slice(0, 10) || "",
    college: details.college || student.college || "",
    department: details.department || student.department || "",
    courseYear: details.course_year || "",
    professor: details.professor_name ?? "",
    professorUserId: details.professor_user_id ?? null,
    collegeDean: details.college_dean_name ?? "",
    departmentChairperson: details.department_chairperson_name ?? "",
    withdraw: details.subjects
      .filter((subject) => subject.revision_action === "WITHDRAW")
      .map((subject) => ({
        course: subject.course_number_section,
        title: subject.course_title,
        units: String(subject.units),
        closed: false,
      })),
    add: details.subjects
      .filter((subject) => subject.revision_action === "ADD")
      .map((subject) => ({
        course: subject.course_number_section,
        title: subject.course_title,
        units: String(subject.units),
        closed: subject.is_closed_subject,
      })),
    loadBeforeUnits: String(details.load_before_units ?? ""),
    loadBeforeHours: String(details.load_before_hours ?? ""),
    loadAfterUnits: String(details.load_after_units ?? ""),
    loadAfterHours: String(details.load_after_hours ?? ""),
    conflict: details.conflict_of_schedule,
    dissolved: details.subjects_dissolved,
    otherReason: details.other_reason ?? "",
    studentSignature: details.student_signature_name || "",
  }
}
