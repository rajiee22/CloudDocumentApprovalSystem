import { useEffect, useRef, useState } from "react"

import { Button, Icon, Modal } from "../ui"

type SignatureMime = "image/png" | "image/jpeg"

type Candidate = {
  mimeType: SignatureMime
  dataUrl: string
}

const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => {
      const result = reader.result

      if (typeof result !== "string") {
        reject(new Error("Unable to process the signature image."))
        return
      }

      resolve(result.split(",")[1] || "")
    }

    reader.onerror = () => {
      reject(new Error("Unable to process the signature image."))
    }

    reader.readAsDataURL(blob)
  })
}

async function imageHasVisibleInk(dataUrl: string): Promise<boolean> {
  if (typeof document === "undefined") return true

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image()
    element.onload = () => resolve(element)
    element.onerror = () => reject(new Error("Unable to read the signature image."))
    element.src = dataUrl
  })

  const maxSample = 700
  const scale = Math.min(
    1,
    maxSample / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height),
  )
  const width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale))
  const height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale))
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) return false

  context.clearRect(0, 0, width, height)
  context.drawImage(image, 0, 0, width, height)
  const { data } = context.getImageData(0, 0, width, height)
  let visiblePixels = 0
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1

  for (let index = 0; index < data.length; index += 4) {
    const alpha = data[index + 3]
    if (alpha < 20) continue

    const red = data[index]
    const green = data[index + 1]
    const blue = data[index + 2]
    if (red < 245 || green < 245 || blue < 245) {
      const pixel = index / 4
      const x = pixel % width
      const y = Math.floor(pixel / width)
      visiblePixels += 1
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }

  return (
    visiblePixels >= 20 &&
    maxX - minX >= 18 &&
    maxY - minY >= 4
  )
}

function canvasHasSignature(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) return false

  const { data, width, height } = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height,
  )
  let visiblePixels = 0
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1

  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < 20) continue
    const pixel = index / 4
    const x = pixel % width
    const y = Math.floor(pixel / width)
    visiblePixels += 1
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }

  return (
    visiblePixels >= 80 &&
    maxX - minX >= 40 &&
    maxY - minY >= 8
  )
}

export function SignatureCaptureDialog({
  subject,
  title = "E-signature required",
  description = "Choose how to provide your signature. This signature is used only for this document and is not saved anywhere.",
  confirmLabel = "Use this signature",
  busyLabel = "Saving signature...",
  onClose,
  onConfirm,
}: {
  subject?: string
  title?: string
  description?: string
  confirmLabel?: string
  busyLabel?: string
  onClose: () => void
  onConfirm: (signatureDataUrl: string) => Promise<boolean>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const drawingRef = useRef(false)
  const hasInkRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)
  const candidateUrlRef = useRef<string | null>(null)
  const submittingRef = useRef(false)

  const [error, setError] = useState("")
  const [tab, setTab] = useState<"draw" | "upload">("draw")
  const [brushSize, setBrushSize] = useState(4)
  const [hasInk, setHasInk] = useState(false)
  const [candidate, setCandidate] = useState<Candidate | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const busy = submitting

  function clearCandidate() {
    if (candidateUrlRef.current) {
      URL.revokeObjectURL(candidateUrlRef.current)
      candidateUrlRef.current = null
    }
    setCandidate(null)
  }

  function resetAllTemporaryData() {
    clearCandidate()
    drawingRef.current = false
    hasInkRef.current = false
    lastPointRef.current = null
    setHasInk(false)
    setError("")
    setBrushSize(4)
    setTab("draw")
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    if (canvas && context) {
      context.clearRect(0, 0, canvas.width, canvas.height)
    }
  }

  useEffect(() => {
    return () => {
      if (candidateUrlRef.current) {
        URL.revokeObjectURL(candidateUrlRef.current)
        candidateUrlRef.current = null
      }
    }
  }, [])

  function getCanvasPoint(
    event: PointerEvent | React.PointerEvent<HTMLCanvasElement>,
  ) {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()

    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    }
  }

  function configureBrush(context: CanvasRenderingContext2D) {
    context.strokeStyle = "#202020"
    context.fillStyle = "#202020"
    context.lineWidth = brushSize
    context.lineCap = "round"
    context.lineJoin = "round"
    context.imageSmoothingEnabled = true
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (busy) return

    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")

    if (!canvas || !context) return

    event.preventDefault()
    canvas.setPointerCapture(event.pointerId)
    drawingRef.current = true

    const point = getCanvasPoint(event)
    lastPointRef.current = point
    configureBrush(context)
    context.beginPath()
    context.arc(point.x, point.y, brushSize / 2, 0, Math.PI * 2)
    context.fill()

    hasInkRef.current = true
    setHasInk(true)
    setError("")
    clearCandidate()
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (busy || !drawingRef.current || !lastPointRef.current) return

    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")

    if (!canvas || !context) return

    event.preventDefault()

    const nativeEvent = event.nativeEvent
    const pointerEvents = nativeEvent.getCoalescedEvents
      ? nativeEvent.getCoalescedEvents()
      : [nativeEvent]

    configureBrush(context)

    for (const pointerEvent of pointerEvents) {
      const point = getCanvasPoint(pointerEvent)
      const previous = lastPointRef.current
      const distance = Math.hypot(point.x - previous.x, point.y - previous.y)
      const spacing = Math.max(1, brushSize * 0.2)
      const steps = Math.max(1, Math.ceil(distance / spacing))

      context.beginPath()
      context.moveTo(previous.x, previous.y)

      for (let index = 1; index <= steps; index++) {
        const ratio = index / steps
        const interpolated = {
          x: previous.x + (point.x - previous.x) * ratio,
          y: previous.y + (point.y - previous.y) * ratio,
        }
        const midpoint = {
          x: (previous.x + interpolated.x) / 2,
          y: (previous.y + interpolated.y) / 2,
        }

        context.quadraticCurveTo(previous.x, previous.y, midpoint.x, midpoint.y)
        context.lineTo(interpolated.x, interpolated.y)
      }

      context.stroke()
      lastPointRef.current = point
    }

    hasInkRef.current = true
    setHasInk(true)
  }

  function handlePointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    drawingRef.current = false
    lastPointRef.current = null

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function clearDrawing() {
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")

    if (canvas && context) {
      context.clearRect(0, 0, canvas.width, canvas.height)
    }

    drawingRef.current = false
    hasInkRef.current = false
    lastPointRef.current = null
    setHasInk(false)
    clearCandidate()
  }

  async function previewDrawing() {
    if (!hasInkRef.current || busy) {
      setError("Please draw your signature first.")
      return
    }

    const canvas = canvasRef.current

    if (!canvas) return

    setError("")

    try {
      if (!canvasHasSignature(canvas)) {
        setError("Draw a complete signature, not a dot or short mark.")
        return
      }

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/png")
      })

      if (!blob) {
        throw new Error("Unable to create the signature preview.")
      }

      if (blob.size > MAX_SIGNATURE_BYTES) {
        throw new Error("The signature image must not exceed 2 MB.")
      }

      const base64 = await blobToBase64(blob)
      const dataUrl = `data:image/png;base64,${base64}`
      const previewUrl = URL.createObjectURL(blob)
      if (candidateUrlRef.current) {
        URL.revokeObjectURL(candidateUrlRef.current)
      }
      candidateUrlRef.current = previewUrl
      setCandidate({ mimeType: "image/png", dataUrl })
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to preview the signature.",
      )
    }
  }

  async function handleFile(file?: File) {
    if (!file || busy) return

    setError("")

    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setError("Please select a PNG or JPEG image.")
      return
    }

    if (file.size > MAX_SIGNATURE_BYTES) {
      setError("The image must not exceed 2 MB.")
      return
    }

    try {
      const base64 = await blobToBase64(file)
      const dataUrl = `data:${file.type};base64,${base64}`

      if (!(await imageHasVisibleInk(dataUrl))) {
        setError("The uploaded image does not contain a visible signature.")
        return
      }

      const previewUrl = URL.createObjectURL(file)
      if (candidateUrlRef.current) {
        URL.revokeObjectURL(candidateUrlRef.current)
      }
      candidateUrlRef.current = previewUrl
      setCandidate({
        mimeType: file.type as SignatureMime,
        dataUrl,
      })
      setTab("upload")
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to read the selected image.",
      )
    }
  }

  async function confirmSignature() {
    if (!candidate) {
      setError("Please draw or upload your signature before continuing.")
      return
    }
    if (submittingRef.current) return

    submittingRef.current = true
    setSubmitting(true)
    setError("")

    try {
      const accepted = await onConfirm(candidate.dataUrl)
      if (!accepted) {
        setError("The signature could not be applied. Please try again.")
        return
      }
      resetAllTemporaryData()
      onClose()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to apply the signature.",
      )
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <Modal
      title={subject ? `${title} · ${subject}` : title}
      className="signature-modal"
      close={() => {
        if (!busy) {
          resetAllTemporaryData()
          onClose()
        }
      }}
    >
      <p className="approval-signature-lead">{description}</p>

      <div className="signature-tabs">
        <button
          className={tab === "draw" ? "active" : ""}
          onClick={() => {
            setTab("draw")
            setError("")
          }}
          disabled={busy}
        >
          <Icon name="pen" size={17} /> Draw E-Signature
        </button>

        <button
          className={tab === "upload" ? "active" : ""}
          onClick={() => {
            setTab("upload")
            setError("")
          }}
          disabled={busy}
        >
          <Icon name="upload" size={17} /> Upload Signature
        </button>
      </div>

      {tab === "draw" ? (
        <div className="signature-pad">
          <div className="signature-brush-control">
            <label htmlFor="signature-brush">
              Brush thickness: {brushSize}px
            </label>

            <input
              id="signature-brush"
              type="range"
              min="1"
              max="14"
              step="1"
              value={brushSize}
              onChange={(event) => setBrushSize(Number(event.target.value))}
              disabled={busy}
            />
          </div>

          <canvas
            ref={canvasRef}
            width={1800}
            height={500}
            aria-label="Draw your e-signature"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              display: "block",
              width: "100%",
              height: "150px",
              touchAction: "none",
              cursor: "crosshair",
            }}
          />

          <div className="pad-line" />

          <small>
            Draw using your mouse, touchscreen, or stylus, then preview the
            signature.
          </small>
        </div>
      ) : (
        <label
          className="upload-zone"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            void handleFile(event.dataTransfer.files?.[0])
          }}
        >
          <Icon name="upload" size={30} />
          <strong>Drop your signature image here</strong>
          <span>or click to browse · PNG or JPG up to 2 MB</span>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg"
            disabled={busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ""
              void handleFile(file)
            }}
          />
        </label>
      )}

      {candidate && (
        <div className="approval-signature-preview">
          <span className="eyebrow">Signature preview (temporary)</span>

          <div className="preview-sign compact">
            <img src={candidate.dataUrl} alt="Signature preview" />
          </div>

          <div className="modal-actions compact">
            {tab === "draw" ? (
              <Button variant="secondary" onClick={clearDrawing} disabled={busy}>
                Redraw
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
              >
                Replace image
              </Button>
            )}
            <Button variant="ghost" onClick={clearDrawing} disabled={busy}>
              Remove
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div className="notification-error" role="alert">
          {error}
        </div>
      )}

      <div className="modal-actions">
        <Button
          variant="secondary"
          onClick={() => {
            if (!busy) {
              resetAllTemporaryData()
              onClose()
            }
          }}
          disabled={busy}
        >
          Cancel
        </Button>

        {tab === "draw" && hasInk && !candidate && (
          <>
            <Button variant="ghost" onClick={clearDrawing} disabled={busy}>
              Clear
            </Button>
            <Button onClick={() => void previewDrawing()} disabled={busy}>
              Preview signature
            </Button>
          </>
        )}

        <Button
          variant="success"
          onClick={() => void confirmSignature()}
          disabled={busy || !candidate}
        >
          {submitting ? busyLabel : confirmLabel}
        </Button>
      </div>
    </Modal>
  )
}
