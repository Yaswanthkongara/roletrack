import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle, ArrowDownWideNarrow, BriefcaseBusiness, CalendarDays, ChevronDown,
  ChevronRight, ClipboardList, Layers3, LogOut, Plus, Search, Send, Sparkles, Users, X,
} from 'lucide-react'
import { deleteApplication, listApplications, saveApplication } from './api.js'
import { emptySummary, statuses } from './applications.js'
import { ApplicationDialog, DeleteDialog } from './components/ApplicationDialogs.jsx'
import { ApplicationTable } from './components/ApplicationTable.jsx'
import { Brand } from './components/Brand.jsx'
import { ThemeToggle } from './components/ThemeToggle.jsx'

const summaryCards = [
  { key: 'total', label: 'Total tracked', icon: Layers3 },
  { key: 'applied', label: 'Applied', icon: Send },
  { key: 'interview', label: 'Interviews', icon: Users },
  { key: 'offer', label: 'Offers', icon: Sparkles },
]

const headerDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
})

function Sidebar({ status, summary, onStatus }) {
  return (
    <aside className="sidebar">
      <Brand />
      <nav className="sidebar-nav" aria-label="Application views">
        <button
          className="sidebar-button sidebar-button--all"
          type="button"
          aria-pressed={!status}
          onClick={() => onStatus('')}
        >
          <ClipboardList size={18} aria-hidden="true" />
          <span>All applications</span>
          <span className="sidebar-count">{summary?.total ?? '—'}</span>
        </button>
        <div className="sidebar-group">Pipeline</div>
        {statuses.map(({ id, label }) => (
          <button
            className="sidebar-button"
            type="button"
            key={id}
            aria-pressed={status === id}
            onClick={() => onStatus(id)}
          >
            <span className={`status-badge--${id} status-dot`} aria-hidden="true" />
            <span>{label}</span>
            <span className="sidebar-count">{summary?.[id] ?? '—'}</span>
          </button>
        ))}
      </nav>
    </aside>
  )
}

function Summary({ summary }) {
  return (
    <dl className="summary" aria-label="Application summary">
      {summaryCards.map(({ key, label, icon: Icon }) => (
        <div className="summary-card" key={key}>
          <dt>
            {label}
            <span className={`summary-icon summary-icon--${key}`} aria-hidden="true"><Icon size={19} /></span>
          </dt>
          <dd>{summary?.[key] ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

function BoardState({ icon: Icon, title, body, action, actionLabel }) {
  return (
    <div className="board-state">
      <span className="board-state-icon"><Icon size={25} strokeWidth={1.6} aria-hidden="true" /></span>
      <p className="board-state-title">{title}</p>
      {body && <p className="board-state-detail">{body}</p>}
      {action && <button className="button button--quiet" type="button" onClick={action}>{actionLabel}</button>}
    </div>
  )
}

export function Dashboard({ user, onSignOut, onSessionExpired }) {
  const searchInput = useRef(null)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('newest')
  const [reload, setReload] = useState(0)
  const [view, setView] = useState({ data: null, loading: true, error: '' })
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [accountError, setAccountError] = useState('')

  useEffect(() => {
    const timeout = setTimeout(() => setQuery(search.trim()), 200)
    return () => clearTimeout(timeout)
  }, [search])

  useEffect(() => {
    const controller = new AbortController()

    setView((previous) => ({ ...previous, loading: true, error: '' }))
    listApplications({ query, status, sort, signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setView({ data, loading: false, error: '' })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          onSessionExpired()
          return
        }
        setView((previous) => ({ ...previous, loading: false, error: error.message }))
      })

    return () => controller.abort()
  }, [query, status, sort, reload, onSessionExpired])

  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 4500)
    return () => clearTimeout(timeout)
  }, [notice])

  function addApplication() {
    setDialog({ action: 'add' })
  }

  function editApplication(application) {
    setDialog({ action: 'edit', application })
  }

  function confirmDelete(application) {
    setDialog({ action: 'delete', application })
  }

  function clearSearch() {
    setSearch('')
    setQuery('')
  }

  function resetFilters() {
    clearSearch()
    setStatus('')
  }

  function refresh() {
    setReload((current) => current + 1)
  }

  async function handleSave(formValues) {
    const id = dialog.application?._id
    try {
      await saveApplication(id, formValues)
    } catch (error) {
      if (error.status === 401) return onSessionExpired()
      throw error
    }
    setDialog(null)
    if (!id) resetFilters()
    setNotice(id ? 'Application updated.' : 'Application added.')
    refresh()
  }

  async function handleDelete() {
    try {
      await deleteApplication(dialog.application._id)
    } catch (error) {
      if (error.status === 401) return onSessionExpired()
      throw error
    }
    setDialog(null)
    setNotice('Application deleted.')
    refresh()
  }

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    setAccountError('')
    try {
      await onSignOut()
    } catch (error) {
      setAccountError(error.message)
      setSigningOut(false)
    }
  }

  const { data, loading, error } = view
  const { applications = [], summary = emptySummary } = data ?? {}
  const filtersActive = Boolean(query || status)
  const updating = loading || search.trim() !== query
  const showCounts = data && !error
  let listContent

  if (error) {
    listContent = <BoardState icon={AlertCircle} title="Applications couldn’t load" body={error} action={refresh} actionLabel="Try again" />
  } else if (!data || (updating && !applications.length)) {
    listContent = <BoardState icon={ClipboardList} title="Loading applications…" />
  } else if (applications.length) {
    listContent = <ApplicationTable applications={applications} onEdit={editApplication} onDelete={confirmDelete} />
  } else if (filtersActive) {
    listContent = <BoardState icon={Search} title="No matching applications" body="Try a different search or status." action={resetFilters} actionLabel="Clear filters" />
  } else {
    listContent = <BoardState icon={BriefcaseBusiness} title="Add your first application" body="Start with a role you’re interested in or one you’ve already applied for." action={addApplication} actionLabel="Add application" />
  }

  return (
    <div className="workspace">
      <a className="skip-link" href="#main">Skip to content</a>
      <Sidebar status={status} summary={showCounts ? summary : null} onStatus={setStatus} />
      <div className="main-column">
        <header className="topbar">
          <div className="mobile-brand"><Brand /></div>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <ChevronRight size={15} aria-hidden="true" />
            <span>Applications</span>
          </div>
          <div className="dashboard-account">
            <div className="topbar-date"><CalendarDays size={16} aria-hidden="true" /> {headerDate.format(new Date())}</div>
            <ThemeToggle />
            <span className="dashboard-account-name" title={user.email}>{user.name}</span>
            <button
              className="button button--quiet dashboard-signout"
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </header>

        <main id="main" className="main-content" tabIndex={-1}>
          {accountError && <p className="dashboard-account-error auth-error" role="alert">{accountError}</p>}
          <section className="hero" aria-labelledby="page-title">
            <div className="hero-shape" aria-hidden="true"><span /><span /><span /></div>
            <h1 id="page-title">Job applications<span>.</span></h1>
            <button className="button button--primary hero-action" type="button" onClick={addApplication}>
              <Plus size={19} aria-hidden="true" />
              Add application
            </button>
          </section>

          <Summary summary={showCounts ? summary : null} />

          <section className="board" aria-labelledby="board-title">
            <div className="board-header">
              <div className="board-heading">
                <h2 id="board-title">Your pipeline</h2>
                <p role="status">
                  {error ? 'List unavailable' : updating ? 'Updating results…' : `${applications.length} ${applications.length === 1 ? 'application' : 'applications'}`}
                </p>
              </div>
              <div className="board-controls" role="group" aria-label="Filter applications">
                <div className="search-control">
                  <Search size={17} aria-hidden="true" />
                  <input
                    ref={searchInput}
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    maxLength={120}
                    placeholder="Company, role or location"
                    aria-label="Search company, role or location"
                  />
                  {search && (
                    <button
                      className="search-clear"
                      type="button"
                      onClick={() => { clearSearch(); searchInput.current.focus() }}
                      aria-label="Clear search"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="select-control">
                  <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
                    <option value="">All statuses</option>
                    {statuses.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </div>
                <div className="select-control sort-control">
                  <ArrowDownWideNarrow size={17} aria-hidden="true" />
                  <select aria-label="Sort applications" value={sort} onChange={(event) => setSort(event.target.value)}>
                    <option value="newest">Newest added</option>
                    <option value="oldest">Oldest added</option>
                    <option value="updated">Last updated</option>
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </div>
              </div>
            </div>
            <div aria-busy={updating}>{listContent}</div>
          </section>
        </main>
      </div>

      {dialog?.action === 'delete' && (
        <DeleteDialog application={dialog.application} onDelete={handleDelete} onClose={() => setDialog(null)} />
      )}
      {dialog && dialog.action !== 'delete' && (
        <ApplicationDialog application={dialog.application} onSave={handleSave} onClose={() => setDialog(null)} />
      )}
      <div className="notice-region" role="status">{notice && <div className="notice">{notice}</div>}</div>
    </div>
  )
}
