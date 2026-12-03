import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib"

import type {
  LeaveOfAbsenceFormData,
  ShifterApplicationFormData,
} from "./applicationForms"
import { trimSignatureDataUrl } from "./pdfGenerator"

const SHIFTER_TEMPLATE =
  "FM-MSU-IIT-RGTR-006 Shifters Application Form (1).pdf"
const LEAVE_TEMPLATE =
  "FM-MSU-IIT-RGTR-002 Application for Leave of Absence (1).pdf"
const INK = rgb(0.08, 0.08, 0.08)

function printableText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\s+/g, " ")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E]/g, "")
    .trim()
}

async function loadTemplate(filename: string): Promise<PDFDocument> {
  const safeFilename = encodeURIComponent(filename)
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
  const url = `${import.meta.env.BASE_URL}templates/${safeFilename}`
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Unable to load the official template ${filename}.`)
  }

  return PDFDocument.load(await response.arrayBuffer())
}

function drawField(
  page: PDFPage,
  font: PDFFont,
  value: string,
  x: number,
  y: number,
  width: number,
  label: string,
  initialSize = 9,
): void {
  const text = printableText(value)
  if (!text) return

  let size = initialSize
  while (font.widthOfTextAtSize(text, size) > width && size > 6) {
    size -= 0.5
  }
  if (font.widthOfTextAtSize(text, size) > width) {
    throw new Error(`${label} is too long to fit the official form.`)
  }

  page.drawText(text, { x, y, size, font, color: INK })
}

function wrapText(
  value: string,
  font: PDFFont,
  size: number,
  width: number,
): string[] {
  const words = printableText(value).split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ""

  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(next, size) <= width) {
      line = next
      continue
    }

    if (line) lines.push(line)
    if (font.widthOfTextAtSize(word, size) > width) {
      throw new Error("A word is too long to fit the official form.")
    }
    line = word
  }
  if (line) lines.push(line)
  return lines
}

function drawMultiline(
  page: PDFPage,
  font: PDFFont,
  value: string,
  x: number,
  firstY: number,
  width: number,
  lineHeight: number,
  maxLines: number,
  label: string,
): void {
  const size = 8.5
  const lines = wrapText(value, font, size, width)
  if (lines.length > maxLines) {
    throw new Error(`${label} is too long for the space on the official form.`)
  }

  lines.forEach((line, index) => {
    page.drawText(line, {
      x,
      y: firstY - index * lineHeight,
      size,
      font,
      color: INK,
    })
  })
}

function drawAddress(
  page: PDFPage,
  font: PDFFont,
  value: string,
  x: number,
  firstY: number,
  firstWidth: number,
  secondX: number,
  secondY: number,
  secondWidth: number,
  label: string,
): void {
  const words = printableText(value).split(/\s+/).filter(Boolean)
  const lines = ["", ""]
  let lineIndex = 0

  for (const word of words) {
    let candidate = lines[lineIndex]
      ? `${lines[lineIndex]} ${word}`
      : word
    if (
      font.widthOfTextAtSize(candidate, 8) > firstWidth &&
      lineIndex === 0
    ) {
      lineIndex = 1
      candidate = word
    }

    const availableWidth = lineIndex === 0 ? firstWidth : secondWidth
    if (font.widthOfTextAtSize(candidate, 8) > availableWidth) {
      throw new Error(`${label} is too long to fit the official form.`)
    }
    lines[lineIndex] = candidate
  }

  drawField(page, font, lines[0], x, firstY, firstWidth, label, 8)
  drawField(page, font, lines[1], secondX, secondY, secondWidth, label, 8)
}

function drawShiftingReason(
  page: PDFPage,
  font: PDFFont,
  value: string,
): void {
  const words = printableText(value).split(/\s+/).filter(Boolean)
  let firstLine = ""
  let nextWord = 0

  for (; nextWord < words.length; nextWord += 1) {
    const candidate = firstLine
      ? `${firstLine} ${words[nextWord]}`
      : words[nextWord]
    if (font.widthOfTextAtSize(candidate, 8.5) > 315) break
    firstLine = candidate
  }

  const secondLine = words.slice(nextWord).join(" ")
  if (font.widthOfTextAtSize(secondLine, 8.5) > 460) {
    throw new Error("Reason for shifting is too long for the official form.")
  }

  if (firstLine) {
    drawField(page, font, firstLine, 238, 499, 315, "Reason for shifting", 8.5)
  }
  if (secondLine) {
    drawField(page, font, secondLine, 93, 486, 460, "Reason for shifting", 8.5)
  }
}

function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return match ? `${match[2]}/${match[3]}/${match[1]}` : printableText(value)
}

function decodeSignature(dataUrl: string): {
  mimeType: "image/png" | "image/jpeg"
  bytes: Uint8Array
} {
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUrl,
  )
  if (!match) {
    throw new Error("The student signature must be a PNG or JPEG image.")
  }

  const binary = atob(match[2])
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  return {
    mimeType: match[1] as "image/png" | "image/jpeg",
    bytes,
  }
}

async function drawStudentSignature(
  pdf: PDFDocument,
  page: PDFPage,
  dataUrl: string | null,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<void> {
  if (!dataUrl) return

  const decoded = decodeSignature(await trimSignatureDataUrl(dataUrl))
  const image =
    decoded.mimeType === "image/png"
      ? await pdf.embedPng(decoded.bytes)
      : await pdf.embedJpg(decoded.bytes)
  const scale = Math.min(width / image.width, height / image.height)
  const imageWidth = image.width * scale
  const imageHeight = image.height * scale

  page.drawImage(image, {
    x: x + (width - imageWidth) / 2,
    y,
    width: imageWidth,
    height: imageHeight,
  })
}

export async function generateShifterApplicationPdf(
  data: ShifterApplicationFormData,
): Promise<Uint8Array> {
  const pdf = await loadTemplate(SHIFTER_TEMPLATE)
  const page = pdf.getPages()[0]
  const font = await pdf.embedFont(StandardFonts.TimesRoman)

  drawField(page, font, data.familyName, 140, 670, 128, "Last name")
  drawField(page, font, data.givenName, 322, 670, 150, "First name")
  drawField(page, font, data.middleName, 486, 670, 40, "Middle initial", 8)
  drawField(page, font, data.studentNumber, 176, 644, 145, "Student ID")
  drawField(
    page,
    font,
    data.semesterAndAcademicYear,
    421,
    644,
    139,
    "Semester and academic year",
    8.5,
  )
  drawAddress(
    page,
    font,
    data.mailingAddress,
    190,
    630,
    358,
    148,
    617,
    185,
    "Mailing address",
  )
  drawField(page, font, data.email, 385, 617, 175, "Email address", 8)
  drawField(
    page,
    font,
    data.currentCourseAndMajor,
    276,
    605,
    278,
    "Present course and major",
    8.5,
  )
  drawMultiline(
    page,
    font,
    data.reasonForPresentCourse,
    99,
    579,
    450,
    12.6,
    2,
    "Reason for enrolling in present course",
  )
  drawField(page, font, data.gpa, 132, 553, 104, "GPA")
  drawField(page, font, data.unitsEarned, 345, 553, 58, "Units earned")
  drawField(page, font, data.unitsFailed, 493, 553, 68, "Units failed")
  drawField(
    page,
    font,
    data.intendedCollege,
    361,
    540,
    193,
    "Intended college or school",
    8.5,
  )
  drawField(page, font, data.intendedCourse, 158, 526, 82, "Intended course")
  drawField(page, font, data.intendedMajor, 290, 526, 93, "Intended major")
  drawField(page, font, data.intendedYearLevel, 476, 526, 75, "Year level")
  drawField(
    page,
    font,
    data.familyMonthlyIncome,
    241,
    512,
    316,
    "Family monthly income",
    8.5,
  )
  drawShiftingReason(page, font, data.reasonForShifting)

  if (data.isFirstTimeShifting) {
    page.drawText("X", {
      x: data.isFirstTimeShifting === "yes" ? 226 : 275,
      y: 465,
      size: 10,
      font,
      color: INK,
    })
  }

  if (data.isFirstTimeShifting === "no") {
    data.previousShifts.forEach((shift, index) => {
      const y = index === 0 ? 453 : 427
      drawField(page, font, shift.termAndYear, 158, y, 147, `Prior shift ${index + 1} term/year`, 8)
      drawField(page, font, shift.fromCourse, 310, y, 90, `Prior shift ${index + 1} from course`, 8)
      drawField(page, font, shift.toCourse, 421, y, 130, `Prior shift ${index + 1} to course`, 8)
    })
  }

  await drawStudentSignature(
    pdf,
    page,
    data.studentSignatureDataUrl,
    94,
    353,
    260,
    26,
  )
  drawField(page, font, formatDate(data.signatureDate), 390, 351, 90, "Signature date")

  return pdf.save()
}

export async function generateLeaveOfAbsencePdf(
  data: LeaveOfAbsenceFormData,
): Promise<Uint8Array> {
  const pdf = await loadTemplate(LEAVE_TEMPLATE)
  const page = pdf.getPages()[0]
  const font = await pdf.embedFont(StandardFonts.TimesRoman)

  drawField(page, font, data.familyName, 125, 660, 160, "Last name")
  drawField(page, font, data.givenName, 290, 660, 185, "First name")
  drawField(page, font, data.middleName, 488, 660, 43, "Middle initial", 8)
  drawField(page, font, data.studentNumber, 162, 626, 85, "Student ID", 8.5)
  drawField(page, font, data.college, 337, 626, 38, "College or school", 6.5)
  drawField(page, font, data.course, 465, 626, 116, "Course", 8)
  drawAddress(
    page,
    font,
    data.mailingAddress,
    165,
    613,
    360,
    165,
    600,
    360,
    "Mailing address",
  )
  drawField(page, font, data.email, 155, 588, 165, "Email address", 8)
  drawField(page, font, data.contactNumber, 447, 588, 119, "Contact number", 8)
  drawField(
    page,
    font,
    `${data.lastAttendedSemester} ${data.lastAttendedAcademicYear}`.trim(),
    284,
    575,
    280,
    "Semester and academic year last attended",
    8,
  )
  drawField(page, font, data.totalUnitsTaken, 240, 562, 125, "Total units taken")
  drawField(page, font, data.totalFailureUnits, 480, 562, 88, "Total failure units")
  drawField(page, font, data.cumulativeGpa, 163, 550, 170, "Cumulative GPA")
  drawField(page, font, data.leavePeriod, 276, 537, 293, "Period covered by leave", 8.5)
  drawMultiline(page, font, data.reason, 93, 512, 470, 12.6, 3, "Reason for leave")

  await drawStudentSignature(
    pdf,
    page,
    data.studentSignatureDataUrl,
    82,
    462,
    235,
    24,
  )
  drawField(page, font, formatDate(data.signatureDate), 381, 461, 100, "Signature date")

  return pdf.save()
}
