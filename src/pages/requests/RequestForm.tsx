import type { LoadRevisionPermit, LoadRevisionSubtype } from "../../types";

import type { AuthenticatedUser } from "../../lib/auth";

import type {
  ShifterApplicationDetails,
  LeaveOfAbsenceDetails,
} from "../../lib/requests";
import type {
  ShifterApplicationFormData,
  LeaveOfAbsenceFormData,
} from "../../lib/applicationForms";

import { isLoadRevision } from "../../data/initialData";
import { LoadRevisionForm } from "./permit/LoadRevisionForm";
import { GenericRequestForm } from "./GenericRequestForm";

export type RequestSubmission =
  | {
      kind: "loadRevision";
      permit: LoadRevisionPermit;
    }
  | {
      kind: "shifter";
      data: ShifterApplicationFormData;
    }
  | {
      kind: "leaveOfAbsence";
      data: LeaveOfAbsenceFormData;
    };

export function RequestForm({
  type,
  cancel,
  submit,
  initialPermit,
  initialRevisionType,
  initialGenericData,
  isResubmission = false,
  studentProfile,
}: {
  type: string;
  cancel: () => void;
  submit: (submission: RequestSubmission) => void;
  initialPermit?: LoadRevisionPermit;
  initialRevisionType?: LoadRevisionSubtype;
  isResubmission?: boolean;
  initialGenericData?: ShifterApplicationDetails | LeaveOfAbsenceDetails;
  studentProfile: AuthenticatedUser;
}) {
  if (isLoadRevision(type)) {
    return (
      <LoadRevisionForm
        cancel={cancel}
        initialData={initialPermit}
        initialRevisionType={initialRevisionType}
        isResubmission={isResubmission}
        studentProfile={studentProfile}
        submit={(permit) =>
          submit({
            kind: "loadRevision",
            permit,
          })
        }
      />
    );
  }

  return (
    <GenericRequestForm
      key={type}
      type={type}
      initialData={initialGenericData}
      isResubmission={isResubmission}
      studentProfile={studentProfile}
      cancel={cancel}
      submit={submit}
    />
  );
}
