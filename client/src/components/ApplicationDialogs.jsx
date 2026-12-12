import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Trash2, X } from 'lucide-react'
import { applicationLimits, emptyApplication, statuses } from '../applications.js'

function Modal({ title, onClose, busy, children, compact = false }) {
  const dialogRef = useRef(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    dialog.querySelector('[data-dialog-focus]')?.focus({ preventScroll: true })
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className={`modal${compact ? ' modal--compact' : ''}`}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <header className="modal-heading">
        <h2 id="dialog-title">{title}</h2>
        <button
          className="icon-button"
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
          disabled={busy}
        >
          <X size={19} aria-hidden="true" />
        </button>
      </header>
      {children}
    </dialog>
  )
}

function Field({ name, label, error, wide, children }) {
  return (
    <div className={`form-field${wide ? ' form-field--wide' : ''}`}>
      <label htmlFor={name}>{label}</label>
      {children}
      {error && <p className="field-error" id={`${name}-error`}>{error}</p>}
    </div>
  )
}

export function ApplicationDialog({ application, onSave, onClose }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      Object.entries(emptyApplication).map(([field, fallback]) => [field, application?.[field] ?? fallback]),
    ),
  )
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)
  const editing = Boolean(application)

  function inputProps(name) {
    const hasError = Boolean(feedback?.fields?.[name])
    return {
      id: name,
      name,
      value: values[name],
      maxLength: applicationLimits[name],
      'aria-invalid': hasError || undefined,
      'aria-describedby': hasError ? `${name}-error` : undefined,
      onChange: (event) => {
        const { value } = event.target
        setValues((previous) => ({ ...previous, [name]: value }))
        if (hasError) {
          setFeedback((previous) => ({
            ...previous,
            fields: { ...previous.fields, [name]: undefined },
          }))
        }
      },
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setFeedback(null)
    setBusy(true)
    try {
      const trimmedValues = Object.fromEntries(
        Object.entries(values).map(([field, value]) => [field, value.trim()]),
      )
      await onSave(trimmedValues)
    } catch (error) {
      setFeedback({ message: error.message, fields: error.fields })
      setBusy(false)
    }
  }

  const fields = feedback?.fields

  return (
    <Modal title={editing ? 'Edit application' : 'Add application'} onClose={onClose} busy={busy}>
      <form onSubmit={submit}>
        <fieldset className="form-grid" disabled={busy}>
          <Field name="company" label="Company" error={fields?.company}>
            <input {...inputProps('company')} data-dialog-focus required placeholder="e.g. Acme" />
          </Field>
          <Field name="role" label="Role" error={fields?.role}>
            <input {...inputProps('role')} required placeholder="e.g. Frontend Developer" />
          </Field>
          <Field name="status" label="Status" error={fields?.status}>
            <select {...inputProps('status')}>
              {statuses.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </Field>
          <Field name="appliedDate" label="Date applied" error={fields?.appliedDate}>
            <input {...inputProps('appliedDate')} type="date" />
          </Field>
          <Field name="location" label="Location" error={fields?.location}>
            <input {...inputProps('location')} placeholder="e.g. Bengaluru, India" />
          </Field>
          <Field name="workMode" label="Work setup" error={fields?.workMode}>
            <select {...inputProps('workMode')}>
              <option value="">Select a work setup</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
            </select>
          </Field>
          <Field name="jobUrl" label="Job posting URL" error={fields?.jobUrl} wide>
            <input {...inputProps('jobUrl')} type="url" placeholder="https://example.com/jobs/123" />
          </Field>
          <Field name="notes" label="Notes" error={fields?.notes} wide>
            <textarea {...inputProps('notes')} rows="3" placeholder="Contacts, next steps, or interview notes" />
          </Field>
        </fieldset>
        {feedback?.message && <p className="form-error" role="alert">{feedback.message}</p>}
        <footer className="modal-actions">
          <button className="button button--quiet" type="button" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="button button--primary" disabled={busy}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Add application'}
            <ArrowUpRight size={16} aria-hidden="true" />
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export function DeleteDialog({ application, onDelete, onClose }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await onDelete()
    } catch (cause) {
      setError(cause.message)
      setBusy(false)
    }
  }

  return (
    <Modal title="Delete application?" onClose={onClose} busy={busy} compact>
      <form onSubmit={submit}>
        <p className="delete-copy">
          This permanently removes <strong>{application.role}</strong> at <strong>{application.company}</strong> from your tracker.
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <footer className="modal-actions">
          <button className="button button--quiet" type="button" onClick={onClose} disabled={busy} data-dialog-focus>Cancel</button>
          <button className="button button--danger" disabled={busy}>
            <Trash2 size={16} aria-hidden="true" />
            {busy ? 'Deleting…' : 'Delete application'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
