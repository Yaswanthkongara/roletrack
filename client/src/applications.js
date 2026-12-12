export const statuses = [
  { id: 'saved', label: 'Saved' },
  { id: 'applied', label: 'Applied' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
]

export const statusLabels = Object.fromEntries(statuses.map(({ id, label }) => [id, label]))

export const emptySummary = { total: 0, saved: 0, applied: 0, interview: 0, offer: 0, rejected: 0 }

export const emptyApplication = {
  company: '',
  role: '',
  location: '',
  workMode: '',
  status: 'saved',
  appliedDate: '',
  jobUrl: '',
  notes: '',
}

export const applicationLimits = {
  company: 100,
  role: 120,
  location: 120,
  jobUrl: 2048,
  notes: 2000,
}

const calendarDate = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatAppliedDate(value) {
  return value ? calendarDate.format(new Date(`${value}T00:00:00Z`)) : '—'
}
