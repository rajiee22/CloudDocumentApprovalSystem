import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib"
import type {
  LoadRevisionPermit,
  PermitApprovalRecord,
  SubjectRow,
} from "../types"
import {
  clearTempApprovalSignaturesForRequest,
  getTempApprovalSignaturesForRequest,
} from "./tempApprovalSignatures"

const TEMPLATE_URL = `${import.meta.env.BASE_URL}templates/FM-MSU-IIT-RGTR-008%20Academic%20Load%20Revision%20Permit.pdf`
const PAGE_HEIGHT = 842
const INK = rgb(0.08, 0.08, 0.08)
const MUTED = rgb(0.45, 0.45, 0.45)

type Align = "left" | "center" | "right"

type DrawOptions = {
  size?: number
  maxWidth?: number
  font?: PDFFont
  align?: Align
  color?: ReturnType<typeof rgb>
}

function clean(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ""

  return String(value)
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E]/g, "")
    .trim()
}

function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)

  return match ? `${match[2]}.${match[3]}.${match[1]}` : clean(value)
}

function drawText(
  page: PDFPage,
  fallbackFont: PDFFont,
  value: string | number | null | undefined,
  x: number,
  top: number,
  options: DrawOptions = {},
): void {
  const text = clean(value)
  if (!text) return

  const size = options.size ?? 9
  const maxWidth = options.maxWidth ?? Number.POSITIVE_INFINITY
  const font = options.font ?? fallbackFont

  let display = text
  while (
    display.length > 1 &&
    font.widthOfTextAtSize(display, size) > maxWidth
  ) {
    display = display.slice(0, -1)
  }

  const width = font.widthOfTextAtSize(display, size)
  let drawX = x
  if (options.align === "center") drawX = x + (maxWidth - width) / 2
  if (options.align === "right") drawX = x + maxWidth - width

  page.drawText(display, {
    x: drawX,
    y: PAGE_HEIGHT - (top + size),
    size,
    font,
    color: options.color ?? INK,
  })
}

function drawWrapped(
  page: PDFPage,
  font: PDFFont,
  value: string,
  x: number,
  top: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
  size = 8.5,
): void {
  const words = clean(value).split(/\s+/).filter(Boolean)
  let current = ""
  let line = 0

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate
      continue
    }

    if (current) {
      drawText(page, font, current, x, top + line * lineHeight, {
        size,
        maxWidth,
      })
      line += 1
      if (line >= maxLines) return
    }

    current = word
  }

  if (current && line < maxLines) {
    drawText(page, font, current, x, top + line * lineHeight, {
      size,
      maxWidth,
    })
  }
}

function drawCheck(page: PDFPage, font: PDFFont, x: number, top: number): void {
  page.drawText("X", {
    x,
    y: PAGE_HEIGHT - (top + 11),
    size: 11,
    font,
    color: INK,
  })
}

function signature(
  permit: LoadRevisionPermit,
  slot: string,
  fallback = "",
): string {
  return permit.signatures[slot] || fallback
}

function approvalFor(
  approvals: PermitApprovalRecord[],
  key: string,
): PermitApprovalRecord | undefined {
  return (
    approvals.find((item) => item.key === key && item.status === "Approved") ??
    approvals.find((item) => item.key === key)
  )
}

function dataUrlToBytes(dataUrl: string): { type: "png" | "jpeg"; bytes: Uint8Array } | null {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!match) return null
  const binary = atob(match[2])
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return { type: match[1] as "png" | "jpeg", bytes }
}

async function trimSignatureDataUrl(dataUrl: string): Promise<string> {
  if (typeof document === "undefined") return dataUrl
  const decoded = dataUrlToBytes(dataUrl)
  if (!decoded) return dataUrl
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error("signature image load failed"))
      image.src = dataUrl
    })
    const canvas = document.createElement("canvas")
    canvas.width = img.naturalWidth || img.width
    canvas.height = img.naturalHeight || img.height
    const ctx = canvas.getContext("2d")
    if (!ctx) return dataUrl
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0)
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    let minX = width, minY = height, maxX = -1, maxY = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3]
        const isWhite = r > 245 && g > 245 && b > 245
        const isTransparent = a < 10
        if (!isWhite && !isTransparent) {
          if (x < minX) minX = x
          if (y < minY) minY = y
          if (x > maxX) maxX = x
          if (y > maxY) maxY = y
        }
      }
    }
    if (maxX < minX || maxY < minY) return dataUrl
    const pad = Math.max(2, Math.round(Math.min(width, height) * 0.02))
    minX = Math.max(0, minX - pad)
    minY = Math.max(0, minY - pad)
    maxX = Math.min(width - 1, maxX + pad)
    maxY = Math.min(height - 1, maxY + pad)
    const tw = maxX - minX + 1
    const th = maxY - minY + 1
    if (tw === width && th === height) return dataUrl
    const out = document.createElement("canvas")
    out.width = tw
    out.height = th
    const octx = out.getContext("2d")
    if (!octx) return dataUrl
    octx.drawImage(canvas, minX, minY, tw, th, 0, 0, tw, th)
    return out.toDataURL(decoded.type === "png" ? "image/png" : "image/jpeg", 0.92)
  } catch {
    return dataUrl
  }
}

async function embedSignatureImage(pdf: PDFDocument, dataUrl: string) {
  const trimmed = await trimSignatureDataUrl(dataUrl)
  const decoded = dataUrlToBytes(trimmed)
  if (!decoded) return null
  return decoded.type === "png"
    ? await pdf.embedPng(decoded.bytes)
    : await pdf.embedJpg(decoded.bytes)
}

const SIGNATURE_MAX_W = 180
const SIGNATURE_MAX_H = 65

async function drawApprovalSignature(
  pdf: PDFDocument,
  page: PDFPage,
  _font: PDFFont,
  approval: PermitApprovalRecord | undefined,
  x: number,
  top: number,
  availableWidth: number,
  availableHeight: number,
  _placeholder: string | null = null,
): Promise<void> {
  const isApproved = approval?.status === "Approved"

  if (isApproved && approval?.signatureDataUrl) {
    const image = await embedSignatureImage(pdf, approval.signatureDataUrl)

    if (image) {
      // Target 180x65pt max; clamp to available area to avoid overlap.
      const boxW = Math.min(availableWidth, SIGNATURE_MAX_W)
      const boxH = Math.min(availableHeight, SIGNATURE_MAX_H)
      const scale = Math.min(boxW / image.width, boxH / image.height)
      const width = image.width * scale
      const height = image.height * scale
      const drawX = x + (boxW - width) / 2
      const drawYTop = top + (boxH - height) / 2

      page.drawImage(image, {
        x: drawX,
        y: PAGE_HEIGHT - (drawYTop + height),
        width,
        height,
      })
      return
    }
  }

  // No signature image available. Do not add status/placeholder text that is
  // not part of the original template; leave the signature area blank.
  return
}

function drawSubjectRow(
  page: PDFPage,
  font: PDFFont,
  row: SubjectRow,
  top: number,
  columns: {
    course: [number, number]
    title: [number, number]
    units: [number, number]
    controller?: [number, number]
    professor?: [number, number]
  },
  names: {
    controller?: string
    professor?: string
  } = {},
): void {
  drawWrapped(
    page,
    font,
    row.course,
    columns.course[0],
    top,
    columns.course[1] - columns.course[0],
    9.5,
    2,
    8,
  )
  drawWrapped(
    page,
    font,
    row.title,
    columns.title[0],
    top,
    columns.title[1] - columns.title[0],
    9.5,
    2,
    8,
  )
  drawText(page, font, row.units, columns.units[0], top, {
    size: 8.5,
    maxWidth: columns.units[1] - columns.units[0],
    align: "center",
  })

  if (columns.controller) {
    drawText(page, font, names.controller, columns.controller[0], top, {
      size: 8.5,
      maxWidth: columns.controller[1] - columns.controller[0],
    })
  }

  if (columns.professor) {
    drawText(page, font, names.professor, columns.professor[0], top, {
      size: 8.5,
      maxWidth: columns.professor[1] - columns.professor[0],
    })
  }
}

function mergeTempSignatures(
  approvals: PermitApprovalRecord[],
  tempSignatures: Record<string, string>,
  permit: LoadRevisionPermit,
): PermitApprovalRecord[] {
  const merged = approvals.map((a) => {
    const temp = tempSignatures[a.key]
    if (temp) {
      const isProf = a.key === "Professor" || /^Withdraw Professor \d+$/i.test(a.key)
      return {
        ...a,
        signatureDataUrl: temp,
        status: a.status === "Approved" ? a.status : "Approved",
        printedName: a.printedName || (isProf ? permit.professor : ""),
      }
    }
    return a
  })
  for (const [key, dataUrl] of Object.entries(tempSignatures)) {
    if (!merged.some((a) => a.key === key)) {
      const printedName =
        key === "Professor" || /^Withdraw Professor \d+$/i.test(key)
          ? permit.professor
          : ""
      merged.push({
        key,
        printedName,
        status: "Approved",
        approvedAt: null,
        signatureDataUrl: dataUrl,
      })
    }
  }
  // If a generic/row professor temp signature exists, make it discoverable by both keys.
  const profKeys = Object.keys(tempSignatures).filter((k) => k === "Professor" || /^Withdraw Professor \d+$/i.test(k))
  for (const pk of profKeys) {
    const dataUrl = tempSignatures[pk]
    const printedName = permit.professor || merged.find((a) => a.key === pk)?.printedName || ""
    for (const alias of ["Professor", "Withdraw Professor 1"]) {
      if (!merged.some((a) => a.key === alias)) {
        merged.push({ key: alias, printedName, status: "Approved", approvedAt: null, signatureDataUrl: dataUrl })
      } else {
        const idx = merged.findIndex((a) => a.key === alias)
        if (idx >= 0 && !merged[idx].signatureDataUrl) {
          merged[idx] = { ...merged[idx], signatureDataUrl: dataUrl, status: "Approved", printedName: merged[idx].printedName || printedName }
        }
      }
    }
  }
  return merged
}

export async function generatePermitPdf(
  permit: LoadRevisionPermit,
  approvals: PermitApprovalRecord[] = [],
  referenceNumber?: string,
): Promise<Uint8Array> {
  const tempSignatures = referenceNumber
    ? getTempApprovalSignaturesForRequest(referenceNumber)
    : {}
  approvals = mergeTempSignatures(approvals, tempSignatures, permit)
  const response = await fetch(TEMPLATE_URL)
  if (!response.ok) {
    throw new Error(`Unable to load PDF template (${response.status})`)
  }

  const pdf = await PDFDocument.load(await response.arrayBuffer())
  const page = pdf.getPage(0)
  const font = await pdf.embedFont(StandardFonts.Helvetica)

  const familyName = clean(permit.familyName)
  const givenNames = [permit.givenName, permit.middleName]
    .map(clean)
    .filter(Boolean)
    .join(" ")
  const fullName = [familyName, givenNames].filter(Boolean).join(", ")

  if (permit.term === "1st Semester") drawCheck(page, font, 67, 168.3)
  if (permit.term === "2nd Semester") drawCheck(page, font, 139, 168.3)
  if (permit.term === "Summer Term") drawCheck(page, font, 211, 168.3)
  drawText(page, font, permit.schoolYear, 373, 168.6, {
    size: 10,
    maxWidth: 62,
  })

  drawText(page, font, fullName, 62, 196, { size: 10, maxWidth: 200 })
  drawText(page, font, permit.studentId, 332, 196, { size: 10, maxWidth: 115 })
  drawText(page, font, formatDate(permit.permitDate), 455, 196, {
    size: 10,
    maxWidth: 110,
  })

  drawText(page, font, permit.college, 62, 220, { size: 9, maxWidth: 200 })
  drawText(page, font, permit.department, 270, 220, { size: 9, maxWidth: 176 })
  drawText(page, font, permit.courseYear, 455, 220, { size: 9, maxWidth: 110 })

  const professorApproval = approvalFor(approvals, "Professor")
  const professorName =
    professorApproval?.printedName ||
    approvals.find((a) => /^Withdraw Professor \d+$/i.test(a.key) && a.printedName)?.printedName ||
    permit.professor ||
    signature(permit, "Professor") ||
    signature(permit, "Withdraw Professor 1")
  const withdrawalSubjects =
    permit.revisionType === "withdraw_all" ? [] : permit.withdraw
  const additionSubjects =
    permit.revisionType === "withdrawal" ||
    permit.revisionType === "withdraw_all"
      ? []
      : permit.add
  const withdrawTops = [270.8, 287.1, 301.6, 315.3, 330.1, 344.4]

  // For adding/legacy, Part 4 professor field should still be filled even with no withdraw rows.
  const withdrawRows =
    withdrawalSubjects.length > 0
      ? withdrawalSubjects.slice(0, withdrawTops.length)
      : permit.revisionType === "adding" || permit.revisionType === "legacy"
        ? [{ course: "", title: "", units: "", closed: false }]
        : []

  for (const [index, row] of withdrawRows.entries()) {
    const top = withdrawTops[index]
    const controllerApproval = approvalFor(
      approvals,
      `Withdraw Controller ${index + 1}`,
    )
    const rowProfessorApproval = approvalFor(
      approvals,
      `Withdraw Professor ${index + 1}`,
    )

    const hasSubjectData = Boolean(row.course || row.title || row.units)
    if (hasSubjectData) {
      drawSubjectRow(
        page,
        font,
        row,
        top,
        {
          course: [67, 141],
          title: [145, 354],
          units: [358, 391],
          controller: [396, 476],
          professor: [481, 562],
        },
        {
          controller:
            controllerApproval?.printedName ??
            signature(permit, `Withdraw Controller ${index + 1}`),
          professor: rowProfessorApproval?.printedName || professorName,
        },
      )

      await drawApprovalSignature(
        pdf,
        page,
        font,
        controllerApproval,
        393,
        top - 4,
        86,
        22,
      )
    }

    await drawApprovalSignature(
      pdf,
      page,
      font,
      rowProfessorApproval ?? (index === 0 ? professorApproval : undefined),
      478,
      top - 4,
      87,
      22,
      null,
    )
    // Redraw printed names above signature image to preserve readability
    if (hasSubjectData) {
      const controllerName =
        controllerApproval?.printedName ??
        signature(permit, `Withdraw Controller ${index + 1}`)
      drawText(page, font, controllerName, 396, top, {
        size: 7.5,
        maxWidth: 80,
      })
    }
    const profName = rowProfessorApproval?.printedName || professorName
    if (profName) {
      drawText(page, font, profName, 481, top, {
        size: 7.5,
        maxWidth: 81,
      })
    }
  }

  const addTops = [414.6, 428.6, 443.1, 458.1]

  for (const [index, row] of additionSubjects
    .slice(0, addTops.length)
    .entries()) {
    const top = addTops[index]
    const controllerApproval = approvalFor(
      approvals,
      `Add Controller ${index + 1}`,
    )

    drawSubjectRow(
      page,
      font,
      row,
      top,
      {
        course: [93, 191],
        title: [195, 420],
        units: [424, 457],
        controller: [461, 562],
      },
      {
        controller:
          controllerApproval?.printedName ??
          signature(permit, `Add Controller ${index + 1}`),
      },
    )

    await drawApprovalSignature(
      pdf,
      page,
      font,
      controllerApproval,
      458,
      top - 4,
      106,
      22,
    )
    drawText(
      page,
      font,
      controllerApproval?.printedName ??
        signature(permit, `Add Controller ${index + 1}`),
      461,
      top,
      { size: 7.5, maxWidth: 101 },
    )
  }

  const closedColumns: Array<[number, number]> = [
    [66, 168],
    [176, 283],
    [291, 398],
    [404, 516],
  ]
  const closedRows = additionSubjects
    .map((row, index) => (row.closed ? index : -1))
    .filter((index) => index >= 0)
    .slice(0, closedColumns.length)

  for (const [position, index] of closedRows.entries()) {
    const [x, width] = closedColumns[position]
    const approval = approvalFor(approvals, `Closed Instructor ${index + 1}`)
    const name =
      approval?.printedName ??
      signature(permit, `Closed Instructor ${index + 1}`)

    await drawApprovalSignature(
      pdf,
      page,
      font,
      approval,
      x,
      476,
      width - x,
      22,
    )
    drawText(page, font, name, x, 484, {
      size: 7.5,
      maxWidth: width - x - 4,
    })
  }

  drawText(page, font, permit.loadBeforeUnits, 67, 535.5, {
    size: 9,
    maxWidth: 42,
    align: "center",
  })
  drawText(page, font, permit.loadBeforeHours, 139, 535.5, {
    size: 9,
    maxWidth: 28,
    align: "center",
  })
  drawText(page, font, permit.loadAfterUnits, 392, 535.5, {
    size: 9,
    maxWidth: 42,
    align: "center",
  })
  drawText(page, font, permit.loadAfterHours, 464, 535.5, {
    size: 9,
    maxWidth: 28,
    align: "center",
  })

  if (permit.conflict) drawCheck(page, font, 66, 584.8)
  if (permit.dissolved) drawCheck(page, font, 174, 584.8)
  drawWrapped(page, font, permit.otherReason, 341, 575.8, 176, 19, 2, 9)
  drawText(page, font, permit.studentSignature, 373, 604, {
    size: 9,
    maxWidth: 125,
    align: "center",
  })

  const approvalLines = [
    {
      key: "Adviser",
      nameX: 102,
      nameTop: 640.3,
      nameWidth: 86,
      signatureX: 190,
      signatureTop: 638.5,
      signatureWidth: 46,
      dateX: 274,
      dateTop: 640.3,
    },
    {
      key: "Chairperson",
      nameX: 123,
      nameTop: 666.5,
      nameWidth: 65,
      signatureX: 190,
      signatureTop: 664.5,
      signatureWidth: 46,
      dateX: 274,
      dateTop: 666.5,
    },
    {
      key: "Dean",
      nameX: 91,
      nameTop: 693,
      nameWidth: 95,
      signatureX: 190,
      signatureTop: 691,
      signatureWidth: 46,
      dateX: 274,
      dateTop: 693,
    },
    {
      key: "Registrar",
      nameX: 110,
      nameTop: 731.1,
      nameWidth: 78,
      signatureX: 190,
      signatureTop: 729,
      signatureWidth: 46,
      dateX: 274,
      dateTop: 731.1,
    },
  ]

  for (const line of approvalLines) {
    const approval = approvalFor(approvals, line.key)

    // Place signature above the "Signature over Printed Name" template label.
    await drawApprovalSignature(
      pdf,
      page,
      font,
      approval,
      line.signatureX - 20,
      line.nameTop - 14,
      180,
      22,
    )
    drawText(
      page,
      font,
      approval?.printedName ?? "",
      line.nameX,
      line.nameTop,
      { size: 9, maxWidth: line.nameWidth },
    )

    if (approval?.status === "Approved" && approval.approvedAt) {
      drawText(
        page,
        font,
        formatDate(approval.approvedAt),
        line.dateX,
        line.dateTop,
        {
          size: 9,
          maxWidth: 69,
        },
      )
    }
  }

  return pdf.save()
}

export async function downloadPermitPdf(
  permit: LoadRevisionPermit,
  approvals: PermitApprovalRecord[] = [],
  fileName = "academic-load-revision-permit.pdf",
  referenceNumber?: string,
): Promise<void> {
  const bytes = await generatePermitPdf(permit, approvals, referenceNumber)
  try {
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(bytes)], {
        type: "application/pdf",
      }),
    )
    const link = document.createElement("a")
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  } finally {
    if (referenceNumber) {
      clearTempApprovalSignaturesForRequest(referenceNumber)
    }
  }
}
