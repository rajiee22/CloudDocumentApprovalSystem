export interface PreviousShift {
  termAndYear: string
  fromCourse: string
  toCourse: string
}

export interface ShifterApplicationFormData {
  familyName: string
  givenName: string
  middleName: string
  studentNumber: string
  semesterAndAcademicYear: string
  mailingAddress: string
  email: string
  currentCourseAndMajor: string
  reasonForPresentCourse: string
  gpa: string
  unitsEarned: string
  unitsFailed: string
  intendedCollege: string
  intendedCourse: string
  intendedMajor: string
  intendedYearLevel: string
  familyMonthlyIncome: string
  reasonForShifting: string
  isFirstTimeShifting: "yes" | "no" | ""
  previousShifts: [PreviousShift, PreviousShift]
  studentSignatureDataUrl: string | null
  signatureDate: string
}

export interface LeaveOfAbsenceFormData {
  familyName: string
  givenName: string
  middleName: string
  studentNumber: string
  college: string
  course: string
  mailingAddress: string
  email: string
  contactNumber: string
  lastAttendedSemester: string
  lastAttendedAcademicYear: string
  totalUnitsTaken: string
  totalFailureUnits: string
  cumulativeGpa: string
  leavePeriod: string
  reason: string
  studentSignatureDataUrl: string | null
  signatureDate: string
}
