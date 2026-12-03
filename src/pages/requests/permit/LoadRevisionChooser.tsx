import { Icon } from "../../../components/ui"
import { getLoadRevisionSubtypeWindow } from "../../../lib/permit"
import type { LoadRevisionSubtype } from "../../../types"

export function LoadRevisionChooser({
  cancel,
  onSelect,
}: {
  cancel: () => void
  onSelect: (revisionType: LoadRevisionSubtype) => void
}) {
  const options: Array<{
    type: "adding" | "withdrawal"
    option: string
    title: string
    icon: "plus" | "rotate"
  }> = [
    {
      type: "adding",
      option: "Option A",
      title: "Adding of Subjects",
      icon: "plus",
    },
    {
      type: "withdrawal",
      option: "Option B",
      title: "Withdrawal of Subjects",
      icon: "rotate",
    },
  ]

  return (
    <>
      <div className="form-page-head">
        <button className="back-link" onClick={cancel}>
          ← Back to forms
        </button>
        <span>Official Registrar Form · FM-MSU-IIT-RGTR-008</span>
        <h2>Academic Load Revision Permit</h2>
        <p>
          Choose the kind of load revision you need. Your selection opens the
          matching permit form and is used automatically in Part 4 of the
          official document.
        </p>
      </div>

      <div className="revision-choice-grid">
        {options.map((option) => (
          <button
            className="revision-choice-card"
            key={option.type}
            type="button"
            onClick={() => onSelect(option.type)}
          >
            <span className={`revision-choice-icon ${option.type}`}>
              <Icon name={option.icon} size={24} />
            </span>

            <span className="revision-choice-copy">
              <small>{option.option}</small>
              <strong>{option.title}</strong>
              <span>{getLoadRevisionSubtypeWindow(option.type)}</span>
            </span>

            <Icon name="arrow" size={18} />
          </button>
        ))}
      </div>
    </>
  )
}
