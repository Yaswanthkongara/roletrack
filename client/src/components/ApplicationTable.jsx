import { ArrowUpRight, MapPin, Pencil, Trash2 } from 'lucide-react'
import { formatAppliedDate, statusLabels } from '../applications.js'

function CompanyMark({ company }) {
  const words = company.split(/\s+/)
  const initials = words.length > 1
    ? words.slice(0, 2).map((word) => Array.from(word)[0]).join('')
    : Array.from(company).slice(0, 2).join('')
  const hue = Array.from(company).reduce((sum, letter) => sum + letter.codePointAt(0), 0) % 5

  return <span className={`company-mark company-mark--${hue}`} aria-hidden="true">{initials}</span>
}

export function ApplicationTable({ applications, onEdit, onDelete }) {
  return (
    <table className="applications-table" aria-label="Job applications" role="table">
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">Role and company</th>
          <th scope="col" role="columnheader">Status</th>
          <th scope="col" role="columnheader">Work setup</th>
          <th scope="col" role="columnheader">Date applied</th>
          <th scope="col" role="columnheader"><span className="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {applications.map((application) => {
          const { _id, role, company, status, workMode, location, appliedDate, jobUrl } = application
          return (
            <tr key={_id} role="row">
              <td className="cell-company" role="cell">
                <div className="row-company">
                  <CompanyMark company={company} />
                  <div className="row-company-text">
                    <button className="row-title" type="button" onClick={() => onEdit(application)}>{role}</button>
                    <span className="row-detail">{company}</span>
                  </div>
                </div>
              </td>
              <td className="cell-status" role="cell">
                <span className={`status-badge status-badge--${status}`}>
                  <span className="status-dot" aria-hidden="true" />
                  {statusLabels[status]}
                </span>
              </td>
              <td className="cell-location" role="cell">
                {location || workMode ? (
                  <div className="row-location">
                    <MapPin size={15} aria-hidden="true" />
                    <div>
                      {location && <div>{location}</div>}
                      {workMode && <div className={location ? 'row-detail' : undefined}>{workMode}</div>}
                    </div>
                  </div>
                ) : '—'}
              </td>
              <td className="cell-date" role="cell">
                {appliedDate ? (
                  <><span className="mobile-date-label" aria-hidden="true">Applied</span><time dateTime={appliedDate}>{formatAppliedDate(appliedDate)}</time></>
                ) : '—'}
              </td>
              <td className="cell-actions" role="cell">
                <div className="row-actions">
                  {jobUrl && (
                    <a
                      className="icon-button"
                      href={jobUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open job posting for ${role} at ${company} in a new tab`}
                      title="Open job posting"
                    >
                      <ArrowUpRight size={17} aria-hidden="true" />
                    </a>
                  )}
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Edit ${role} at ${company}`}
                    title="Edit application"
                    onClick={() => onEdit(application)}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                  <button
                    className="icon-button icon-button--danger"
                    type="button"
                    aria-label={`Delete ${role} at ${company}`}
                    title="Delete application"
                    onClick={() => onDelete(application)}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
