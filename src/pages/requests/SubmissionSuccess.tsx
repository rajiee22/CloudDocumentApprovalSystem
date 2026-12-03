import type { RequestItem } from "../../types";
import { Button, Icon, StatusBadge } from "../../components/ui";

export function SubmissionSuccess({
  request,
  signedPdfUrl,
  done,
}: {
  request: RequestItem;
  signedPdfUrl?: string | null;
  done: () => void;
}) {
  const isOfficialApplication =
    request.type === "Shifter's Application Form" ||
    request.type === "Leave of Absence Form"

  return (
    <div className="success-page">
      <div className="success-ring">
        <Icon name="check" size={32} />
      </div>
      <span className="eyebrow">Request received</span>
      <h2>Your document is on its way.</h2>
      <p>
        We've submitted your request and notified the first designated approver.
        You can follow every update from My Requests.
      </p>
      <div className="receipt">
        <span>Reference number</span>
        <strong>{request.id}</strong>
        <button onClick={() => navigator.clipboard?.writeText(request.id)}>
          Copy
        </button>
        <hr />
        <div>
          <span>Document</span>
          <b>{request.type}</b>
        </div>
        <div>
          <span>Status</span>
          <StatusBadge status="Pending" />
        </div>
        <div>
          <span>Submitted</span>
          <b>{request.date}</b>
        </div>
      </div>
      {isOfficialApplication && (
        <div className="application-form-warning success-form-warning" role="note">
          <strong>Keep your completed PDF.</strong>
          <span>
            The existing request service does not retain all official-form
            fields or the student signature. This copy is generated for this
            submission and is not available for later regeneration.
          </span>
        </div>
      )}
      <div className="success-actions">
        {signedPdfUrl && (
          <a
            className="btn btn-secondary"
            href={signedPdfUrl}
            download={`${request.id}.pdf`}
          >
            <Icon name="download" size={17} />
            <span>
              {isOfficialApplication
                ? "Download completed official form PDF"
                : "Download signed permit PDF"}
            </span>
          </a>
        )}
        <Button onClick={done}>Track my request</Button>
        <Button variant="secondary" onClick={() => window.print()}>
          Print receipt
        </Button>
      </div>
    </div>
  );
}
