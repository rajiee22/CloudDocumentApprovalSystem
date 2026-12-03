import { useState, type FormEvent } from "react"

import type { AuthenticatedUser } from "../../lib/auth"
import type {
  ShifterApplicationDetails,
  LeaveOfAbsenceDetails,
} from "../../lib/requests"
import {
  type LeaveOfAbsenceFormData,
  type PreviousShift,
  type ShifterApplicationFormData,
} from "../../lib/applicationForms"
import { getStudentProfileStatus } from "../../lib/studentProfile"
import { Button, Field, Icon, Modal } from "../../components/ui"
import { SignatureCaptureDialog } from "../../components/signatures/SignatureCaptureDialog"

type GenericRequestSubmission =
  | { kind: "shifter"; data: ShifterApplicationFormData }
  | { kind: "leaveOfAbsence"; data: LeaveOfAbsenceFormData }

const emptyPreviousShift = (): PreviousShift => ({
  termAndYear: "",
  fromCourse: "",
  toCourse: "",
})

function today(): string {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

function getStudentNames(studentProfile: AuthenticatedUser) {
  return {
    familyName: studentProfile.familyName,
    givenName: studentProfile.givenName,
    middleName: studentProfile.middleName?.trim()
      ? `${studentProfile.middleName.trim()[0]}.`
      : "",
    studentNumber: studentProfile.studentNumber ?? "",
  }
}

export function GenericRequestForm({
  type,
  cancel,
  submit,
  initialData,
  isResubmission = false,
  studentProfile,
}: {
  type: string
  cancel: () => void
  submit: (data: GenericRequestSubmission) => void
  initialData?: ShifterApplicationDetails | LeaveOfAbsenceDetails
  isResubmission?: boolean
  studentProfile: AuthenticatedUser
}) {
  const isShifter = type === "Shifter's Application Form"
  const profileStatus = getStudentProfileStatus(studentProfile)
  const names = getStudentNames(studentProfile)
  const [shifter, setShifter] = useState<ShifterApplicationFormData>(() => ({
    ...names,
    semesterAndAcademicYear: "",
    mailingAddress: "",
    email: studentProfile.email,
    currentCourseAndMajor:
      initialData && "current_program" in initialData
        ? initialData.current_program
        : studentProfile.program ?? "",
    reasonForPresentCourse: "",
    gpa: "",
    unitsEarned: "",
    unitsFailed: "",
    intendedCollege: "",
    intendedCourse:
      initialData && "intended_program" in initialData
        ? initialData.intended_program
        : "",
    intendedMajor: "",
    intendedYearLevel: "",
    familyMonthlyIncome: "",
    reasonForShifting:
      initialData && "reason_for_shifting" in initialData
        ? initialData.reason_for_shifting
        : "",
    isFirstTimeShifting: "",
    previousShifts: [emptyPreviousShift(), emptyPreviousShift()],
    studentSignatureDataUrl: null,
    signatureDate: today(),
  }))
  const [leave, setLeave] = useState<LeaveOfAbsenceFormData>(() => ({
    ...names,
    college: "",
    course: studentProfile.program ?? "",
    mailingAddress: "",
    email: studentProfile.email,
    contactNumber: "",
    lastAttendedSemester:
      initialData && "reason_of_absence" in initialData
        ? initialData.semester
        : "",
    lastAttendedAcademicYear:
      initialData && "reason_of_absence" in initialData
        ? initialData.current_academic_year
        : "",
    totalUnitsTaken: "",
    totalFailureUnits: "",
    cumulativeGpa: "",
    leavePeriod: "",
    reason:
      initialData && "reason_of_absence" in initialData
        ? initialData.reason_of_absence
        : "",
    studentSignatureDataUrl: null,
    signatureDate: today(),
  }))
  const [confirm, setConfirm] = useState(false)
  const [signatureOpen, setSignatureOpen] = useState(false)
  const [error, setError] = useState("")

  function updateShifter<K extends keyof ShifterApplicationFormData>(
    key: K,
    value: ShifterApplicationFormData[K],
  ) {
    setShifter((current) => ({ ...current, [key]: value }))
    setError("")
  }

  function updateLeave<K extends keyof LeaveOfAbsenceFormData>(
    key: K,
    value: LeaveOfAbsenceFormData[K],
  ) {
    setLeave((current) => ({ ...current, [key]: value }))
    setError("")
  }

  function updatePreviousShift(
    index: 0 | 1,
    key: keyof PreviousShift,
    value: string,
  ) {
    setShifter((current) => {
      const previousShifts: [PreviousShift, PreviousShift] = [
        { ...current.previousShifts[0] },
        { ...current.previousShifts[1] },
      ]
      previousShifts[index][key] = value
      return { ...current, previousShifts }
    })
    setError("")
  }

  function validate(event: FormEvent) {
    event.preventDefault()

    if (!profileStatus.complete) {
      setError(profileStatus.message)
      return
    }

    const requiredValues = isShifter
      ? [
          shifter.familyName,
          shifter.givenName,
          shifter.studentNumber,
          shifter.semesterAndAcademicYear,
          shifter.mailingAddress,
          shifter.email,
          shifter.currentCourseAndMajor,
          shifter.reasonForPresentCourse,
          shifter.gpa,
          shifter.unitsEarned,
          shifter.unitsFailed,
          shifter.intendedCollege,
          shifter.intendedCourse,
          shifter.intendedMajor,
          shifter.intendedYearLevel,
          shifter.familyMonthlyIncome,
          shifter.reasonForShifting,
          shifter.signatureDate,
        ]
      : [
          leave.familyName,
          leave.givenName,
          leave.studentNumber,
          leave.college,
          leave.course,
          leave.mailingAddress,
          leave.email,
          leave.contactNumber,
          leave.lastAttendedSemester,
          leave.lastAttendedAcademicYear,
          leave.totalUnitsTaken,
          leave.totalFailureUnits,
          leave.cumulativeGpa,
          leave.leavePeriod,
          leave.reason,
          leave.signatureDate,
        ]

    if (requiredValues.some((value) => !value.trim())) {
      setError("Complete all fields marked * before continuing.")
      return
    }

    if (isShifter) {
      if (!shifter.isFirstTimeShifting) {
        setError("Select whether this is your first time shifting.")
        return
      }

      if (
        shifter.isFirstTimeShifting === "no" &&
        shifter.previousShifts.some((shift) =>
          Object.values(shift).some((value) => !value.trim()),
        )
      ) {
        setError("Complete both previous-shift rows when applicable.")
        return
      }

      if (!shifter.studentSignatureDataUrl) {
        setError("Provide the student's signature before continuing.")
        return
      }
    } else if (!leave.studentSignatureDataUrl) {
      setError("Provide the student's signature before continuing.")
      return
    }

    setError("")
    setConfirm(true)
  }

  function confirmSubmission() {
    if (isShifter) {
      submit({ kind: "shifter", data: shifter })
    } else {
      submit({ kind: "leaveOfAbsence", data: leave })
    }
  }

  const signature = isShifter
    ? shifter.studentSignatureDataUrl
    : leave.studentSignatureDataUrl

  return (
    <>
      <div className="form-page-head">
        <button className="back-link" onClick={cancel}>
          ← Back to forms
        </button>

        <span>New request</span>
        <h2>{type}</h2>
        <p>
          Complete the official form fields below. Fields marked with * are
          required.
        </p>
      </div>

      <form className="request-form official-application-form" onSubmit={validate}>
        {!profileStatus.complete && (
          <div className="form-error-banner profile-notice" role="alert">
            <Icon name="x" size={17} />
            <span>{profileStatus.message}</span>
          </div>
        )}

        {isShifter ? (
          <>
            <section className="form-section">
              <div className="section-number section-number-empty" aria-hidden="true" />
              <div className="section-body">
                <div className="section-title">
                  <h3>Student information</h3>
                  <p>Enter the information in the order shown on the official form.</p>
                </div>
                <div className="form-grid">
                  <Field label="1. Name — Last Name" required>
                    <input value={shifter.familyName} readOnly required />
                  </Field>
                  <Field label="1. Name — First Name" required>
                    <input value={shifter.givenName} readOnly required />
                  </Field>
                  <Field label="1. Name — M.I.">
                    <input value={shifter.middleName} readOnly />
                  </Field>
                  <Field label="2. Student ID No." required>
                    <input value={shifter.studentNumber} readOnly required />
                  </Field>
                  <Field label="2. Sem. and A.Y." required>
                    <input
                      value={shifter.semesterAndAcademicYear}
                      onChange={(event) =>
                        updateShifter("semesterAndAcademicYear", event.target.value)
                      }
                      maxLength={60}
                      required
                    />
                  </Field>
                  <Field label="3. Mailing Address" required>
                    <textarea
                      value={shifter.mailingAddress}
                      onChange={(event) =>
                        updateShifter("mailingAddress", event.target.value)
                      }
                      rows={2}
                      maxLength={100}
                      required
                    />
                  </Field>
                  <Field label="3. E-mail" required>
                    <input
                      type="email"
                      value={shifter.email}
                      readOnly
                      required
                    />
                  </Field>
                  <Field label="4. Present Course and Major at MSU-IIT" required>
                    <input
                      value={shifter.currentCourseAndMajor}
                      onChange={(event) =>
                        updateShifter("currentCourseAndMajor", event.target.value)
                      }
                      maxLength={100}
                      required
                    />
                  </Field>
                  <Field
                    label="5. Reason/s for Enrolling in Present Course"
                    required
                    className="form-field-full"
                  >
                    <textarea
                      value={shifter.reasonForPresentCourse}
                      onChange={(event) =>
                        updateShifter("reasonForPresentCourse", event.target.value)
                      }
                      rows={3}
                      maxLength={160}
                      required
                    />
                  </Field>
                  <Field label="6. GPA" required>
                    <input
                      value={shifter.gpa}
                      onChange={(event) => updateShifter("gpa", event.target.value)}
                      maxLength={12}
                      required
                    />
                  </Field>
                  <Field label="6. Units Earned" required>
                    <input
                      value={shifter.unitsEarned}
                      onChange={(event) =>
                        updateShifter("unitsEarned", event.target.value)
                      }
                      maxLength={12}
                      required
                    />
                  </Field>
                  <Field label="6. Units Failed" required>
                    <input
                      value={shifter.unitsFailed}
                      onChange={(event) =>
                        updateShifter("unitsFailed", event.target.value)
                      }
                      maxLength={12}
                      required
                    />
                  </Field>
                  <Field label="7. Application to Shift to the College/School of" required>
                    <input
                      value={shifter.intendedCollege}
                      onChange={(event) =>
                        updateShifter("intendedCollege", event.target.value)
                      }
                      maxLength={80}
                      required
                    />
                  </Field>
                  <Field label="8. Course" required>
                    <input
                      value={shifter.intendedCourse}
                      onChange={(event) =>
                        updateShifter("intendedCourse", event.target.value)
                      }
                      maxLength={60}
                      required
                    />
                  </Field>
                  <Field label="8. Major" required>
                    <input
                      value={shifter.intendedMajor}
                      onChange={(event) =>
                        updateShifter("intendedMajor", event.target.value)
                      }
                      maxLength={60}
                      required
                    />
                  </Field>
                  <Field label="8. Year Level" required>
                    <input
                      value={shifter.intendedYearLevel}
                      onChange={(event) =>
                        updateShifter("intendedYearLevel", event.target.value)
                      }
                      maxLength={30}
                      required
                    />
                  </Field>
                  <Field label="9. Total Family Monthly Income" required>
                    <input
                      value={shifter.familyMonthlyIncome}
                      onChange={(event) =>
                        updateShifter("familyMonthlyIncome", event.target.value)
                      }
                      maxLength={40}
                      required
                    />
                  </Field>
                  <Field
                    label="10. Reason/s for Shifting"
                    required
                    className="form-field-full"
                  >
                    <textarea
                      value={shifter.reasonForShifting}
                      onChange={(event) =>
                        updateShifter("reasonForShifting", event.target.value)
                      }
                      rows={3}
                      maxLength={160}
                      required
                    />
                  </Field>
                  <Field label="11. Is this your first time to shift?" required>
                    <select
                      value={shifter.isFirstTimeShifting}
                      onChange={(event) =>
                        updateShifter(
                          "isFirstTimeShifting",
                          event.target.value as ShifterApplicationFormData["isFirstTimeShifting"],
                        )
                      }
                      required
                    >
                      <option value="">Select one</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  </Field>
                </div>
                {shifter.isFirstTimeShifting === "no" && (
                  <div className="form-grid previous-shift-grid">
                    {shifter.previousShifts.map((shift, index) => (
                      <div className="previous-shift-row" key={index}>
                        <strong>{index === 0 ? "12a" : "12b"}.</strong>
                        <Field label="Term and School Year Shifted" required>
                          <input
                            value={shift.termAndYear}
                            onChange={(event) =>
                              updatePreviousShift(
                                index as 0 | 1,
                                "termAndYear",
                                event.target.value,
                              )
                            }
                            maxLength={40}
                            required
                          />
                        </Field>
                        <Field label="From What Course" required>
                          <input
                            value={shift.fromCourse}
                            onChange={(event) =>
                              updatePreviousShift(
                                index as 0 | 1,
                                "fromCourse",
                                event.target.value,
                              )
                            }
                            maxLength={40}
                            required
                          />
                        </Field>
                        <Field label="To What Course" required>
                          <input
                            value={shift.toCourse}
                            onChange={(event) =>
                              updatePreviousShift(
                                index as 0 | 1,
                                "toCourse",
                                event.target.value,
                              )
                            }
                            maxLength={40}
                            required
                          />
                        </Field>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="form-section">
              <div className="section-number section-number-empty" aria-hidden="true" />
              <div className="section-body">
                <div className="section-title">
                  <h3>Student certification and signature</h3>
                  <p>
                    I certify that the information given above is correct and
                    complete. Any falsification of information can subject me
                    to disciplinary actions based on existing Institute rules
                    and regulations.
                  </p>
                </div>
                <StudentSignatureSection
                  signature={shifter.studentSignatureDataUrl}
                  signatureDate={shifter.signatureDate}
                  onProvide={() => setSignatureOpen(true)}
                  onRemove={() => updateShifter("studentSignatureDataUrl", null)}
                  onDateChange={(value) => updateShifter("signatureDate", value)}
                />
              </div>
            </section>

            <UniversityApprovalFields type="shifter" />
          </>
        ) : (
          <>
            <section className="form-section">
              <div className="section-number section-number-empty" aria-hidden="true" />
              <div className="section-body">
                <div className="section-title">
                  <h3>Student and academic information</h3>
                  <p>Fields are shown in the same order and with the same numbering as the official form.</p>
                </div>
                <div className="form-grid">
                  <Field label="1. Name — Last Name" required>
                    <input value={leave.familyName} readOnly required />
                  </Field>
                  <Field label="1. Name — First Name" required>
                    <input value={leave.givenName} readOnly required />
                  </Field>
                  <Field label="1. Name — M.I.">
                    <input value={leave.middleName} readOnly />
                  </Field>
                  <Field label="2. Student ID No." required>
                    <input value={leave.studentNumber} readOnly required />
                  </Field>
                  <Field label="2. College/School" required>
                    <input
                      value={leave.college}
                      onChange={(event) => updateLeave("college", event.target.value)}
                      placeholder="College/school abbreviation"
                      maxLength={10}
                      required
                    />
                  </Field>
                  <Field label="2. Course" required>
                    <input
                      value={leave.course}
                      onChange={(event) => updateLeave("course", event.target.value)}
                      maxLength={60}
                      required
                    />
                  </Field>
                  <Field label="3. Mailing Address" required className="form-field-full">
                    <textarea
                      value={leave.mailingAddress}
                      onChange={(event) =>
                        updateLeave("mailingAddress", event.target.value)
                      }
                      rows={2}
                      maxLength={120}
                      required
                    />
                  </Field>
                  <Field label="5. E-mail address" required>
                    <input type="email" value={leave.email} readOnly required />
                  </Field>
                  <Field label="5. Contact No." required>
                    <input
                      value={leave.contactNumber}
                      onChange={(event) =>
                        updateLeave("contactNumber", event.target.value)
                      }
                      maxLength={30}
                      required
                    />
                  </Field>
                  <Field label="4. Semester and Academic Year Last Attended — Semester" required>
                    <select
                      value={leave.lastAttendedSemester}
                      onChange={(event) =>
                        updateLeave("lastAttendedSemester", event.target.value)
                      }
                      required
                    >
                      <option value="">Select a semester</option>
                      <option value="1st Semester">1st Semester</option>
                      <option value="2nd Semester">2nd Semester</option>
                      <option value="Summer Term">Summer Term</option>
                    </select>
                  </Field>
                  <Field label="4. Semester and Academic Year Last Attended — A.Y." required>
                    <input
                      value={leave.lastAttendedAcademicYear}
                      onChange={(event) =>
                        updateLeave("lastAttendedAcademicYear", event.target.value)
                      }
                      maxLength={30}
                      required
                    />
                  </Field>
                  <Field label="5. Total Number of Units Taken" required>
                    <input
                      value={leave.totalUnitsTaken}
                      onChange={(event) =>
                        updateLeave("totalUnitsTaken", event.target.value)
                      }
                      maxLength={15}
                      required
                    />
                  </Field>
                  <Field label="5. Total Failure (units)" required>
                    <input
                      value={leave.totalFailureUnits}
                      onChange={(event) =>
                        updateLeave("totalFailureUnits", event.target.value)
                      }
                      maxLength={15}
                      required
                    />
                  </Field>
                  <Field label="6. Cumulative GPA" required>
                    <input
                      value={leave.cumulativeGpa}
                      onChange={(event) =>
                        updateLeave("cumulativeGpa", event.target.value)
                      }
                      maxLength={15}
                      required
                    />
                  </Field>
                  <Field label="7. Period Covered by Leave of Absence" required>
                    <input
                      value={leave.leavePeriod}
                      onChange={(event) => updateLeave("leavePeriod", event.target.value)}
                      maxLength={80}
                      required
                    />
                  </Field>
                  <Field
                    label="8. Reason(s) for leave of absence"
                    required
                    className="form-field-full"
                  >
                    <textarea
                      value={leave.reason}
                      onChange={(event) => updateLeave("reason", event.target.value)}
                      rows={4}
                      maxLength={260}
                      required
                    />
                  </Field>
                </div>
              </div>
            </section>

            <section className="form-section">
              <div className="section-number section-number-empty" aria-hidden="true" />
              <div className="section-body">
                <div className="section-title">
                  <h3>Student signature and date</h3>
                  <p>This signature is the student's signature on the official application.</p>
                </div>
                <StudentSignatureSection
                  signature={leave.studentSignatureDataUrl}
                  signatureDate={leave.signatureDate}
                  onProvide={() => setSignatureOpen(true)}
                  onRemove={() => updateLeave("studentSignatureDataUrl", null)}
                  onDateChange={(value) => updateLeave("signatureDate", value)}
                />
              </div>
            </section>

            <UniversityApprovalFields type="leave" />
            <section className="form-section">
              <div className="section-number section-number-empty" aria-hidden="true" />
              <div className="section-body">
                <div className="section-title">
                  <h3>Instructions</h3>
                </div>
                <div className="approval-field-list">
                  <span>
                    Accomplish in 3 copies – for the Registrar, the Department
                    and the Student.
                  </span>
                  <span>
                    If currently registered, file also a withdrawal form (Form
                    8: Academic Load Revision Permit) provided that it is done
                    within the withdrawal period.
                  </span>
                </div>
              </div>
            </section>
          </>
        )}

        <div className="application-form-warning" role="note">
          <strong>Important: keep your generated PDF.</strong>
          <span>
            The existing request service stores only its legacy summary fields.
            Other form fields and your signature are included in the PDF
            generated now, but are not saved for approvers or later downloads.
          </span>
        </div>

        {error && (
          <div className="form-error-banner" role="alert">
            <Icon name="x" size={17} />
            <span>{error}</span>
          </div>
        )}

        <div className="form-actions">
          <Button variant="secondary" onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={!profileStatus.complete}>
            Review and submit <Icon name="arrow" size={16} />
          </Button>
        </div>
      </form>

      {signatureOpen && (
        <SignatureCaptureDialog
          title="Student signature"
          description="Provide your signature for the student signature line on this official form. It is held temporarily in memory for PDF generation and is not sent to the request service."
          confirmLabel="Use this student signature"
          busyLabel="Applying signature..."
          onClose={() => setSignatureOpen(false)}
          onConfirm={async (signatureDataUrl) => {
            if (isShifter) {
              updateShifter("studentSignatureDataUrl", signatureDataUrl)
            } else {
              updateLeave("studentSignatureDataUrl", signatureDataUrl)
            }
            return true
          }}
        />
      )}

      {confirm && (
        <Modal
          title={
            isResubmission ? "Resubmit this request?" : "Submit this request?"
          }
          close={() => setConfirm(false)}
        >
          <div className="confirm-icon">
            <Icon name="file" />
          </div>
          <p>
            You're about to submit your <strong>{type}</strong>. The request
            will be routed through the existing approval workflow.
          </p>
          <div className="modal-summary">
            <span>Student</span>
            <strong>
              {[studentProfile.givenName, studentProfile.middleName, studentProfile.familyName]
                .filter(Boolean)
                .join(" ")}
            </strong>
            <span>Document</span>
            <strong>{type}</strong>
            <span>Student signature</span>
            <strong>Provided for this PDF only</strong>
          </div>
          <div className="modal-actions">
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Go back
            </Button>
            <Button onClick={confirmSubmission}>
              {isResubmission ? "Confirm resubmission" : "Confirm submission"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}

function StudentSignatureSection({
  signature,
  signatureDate,
  onProvide,
  onRemove,
  onDateChange,
}: {
  signature: string | null
  signatureDate: string
  onProvide: () => void
  onRemove: () => void
  onDateChange: (value: string) => void
}) {
  return (
    <div className="student-application-signature">
      <div>
        <span className="field-label">
          Student's signature over printed name <em>*</em>
        </span>
        {signature ? (
          <div className="student-signature-preview">
            <img src={signature} alt="Your student signature preview" />
          </div>
        ) : (
          <div className="student-signature-preview signature-empty">
            No student signature provided
          </div>
        )}
        <div className="student-signature-actions">
          <Button variant="secondary" onClick={onProvide}>
            <Icon name="pen" size={16} />
            {signature ? "Replace signature" : "Draw or upload signature"}
          </Button>
          {signature && (
            <Button variant="ghost" onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
        <small>
          Student signature only. University personnel complete the approval
          signatures on the form.
        </small>
      </div>
      <Field label="Date" required>
        <input
          type="date"
          value={signatureDate}
          onChange={(event) => onDateChange(event.target.value)}
          required
        />
      </Field>
    </div>
  )
}

function UniversityApprovalFields({ type }: { type: "shifter" | "leave" }) {
  return (
    <section className="form-section university-approval-section">
      <div className="section-number section-number-empty" aria-hidden="true" />
      <div className="section-body">
        <div className="section-title">
          <h3>
            {type === "shifter"
              ? "Department and Registrar approvals"
              : "University approvals and consent"}
          </h3>
          <p>For university personnel only. Students do not complete these fields.</p>
        </div>
        {type === "shifter" ? (
          <div className="approval-field-list">
            <strong>Action Taken from the Previous Department</strong>
            <span>Approved / Disapproved · Adviser signature and date</span>
            <span>Approved / Disapproved · Chairperson signature and date</span>
            <strong>Action Taken from the New Department/College</strong>
            <span>Approved / Disapproved · Adviser signature and date</span>
            <span>Approved / Disapproved · Chairperson signature and date</span>
            <span>Approved / Disapproved · Dean signature and date</span>
            <strong>Institute Registrar approval and signature</strong>
          </div>
        ) : (
          <div className="approval-field-list">
            <strong>Approval / Disapproval</strong>
            <span>Adviser signature and date</span>
            <span>Chairperson signature and date</span>
            <span>Dean signature and date</span>
            <strong>Parental/Marital Consent · Approved</strong>
            <span>Signature over Printed Name</span>
            <strong>Institute Registrar signature</strong>
          </div>
        )}
      </div>
    </section>
  )
}
