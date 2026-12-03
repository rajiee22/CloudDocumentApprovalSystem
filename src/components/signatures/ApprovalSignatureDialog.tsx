import { SignatureCaptureDialog } from "./SignatureCaptureDialog"

export function ApprovalSignatureDialog({
  requestId,
  onClose,
  onApprove,
}: {
  requestId: string
  onClose: () => void
  onApprove: (signatureDataUrl: string) => Promise<boolean>
}) {
  return (
    <SignatureCaptureDialog
      subject={requestId}
      title="E-signature required"
      description="Choose how to provide your approval signature. This signature is used only for this approval and is not saved anywhere."
      confirmLabel="Confirm approval"
      busyLabel="Submitting approval..."
      onClose={onClose}
      onConfirm={onApprove}
    />
  )
}
