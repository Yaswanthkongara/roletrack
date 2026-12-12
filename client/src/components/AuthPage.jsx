import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ClipboardList, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { authenticate } from '../api.js'
import { Brand } from './Brand.jsx'
import { ThemeToggle } from './ThemeToggle.jsx'

function AuthHeader() {
  return (
    <header className="auth-header">
      <Brand />
      <ThemeToggle />
    </header>
  )
}

function PipelinePreview() {
  return (
    <aside className="auth-preview" aria-hidden="true">
      <div className="auth-preview-icon"><ClipboardList size={24} strokeWidth={1.7} /></div>
      <h2>Example pipeline</h2>
      <div className="auth-preview-board">
        <div className="auth-preview-heading">
          <span>Role and company</span>
          <span>Status</span>
        </div>
        <div className="auth-preview-row">
          <span className="company-mark company-mark--0">NS</span>
          <span className="auth-preview-role"><strong>Frontend Developer</strong><small>Northstar Studio</small></span>
          <span className="status-badge status-badge--interview"><span className="status-dot" />Interview</span>
        </div>
        <div className="auth-preview-row">
          <span className="company-mark company-mark--2">ED</span>
          <span className="auth-preview-role"><strong>Software Engineer</strong><small>Evergreen Digital</small></span>
          <span className="status-badge status-badge--offer"><span className="status-dot" />Offer</span>
        </div>
        <div className="auth-preview-row">
          <span className="company-mark company-mark--3">LL</span>
          <span className="auth-preview-role"><strong>Full Stack Developer</strong><small>Loomwork Labs</small></span>
          <span className="status-badge status-badge--applied"><span className="status-dot" />Applied</span>
        </div>
      </div>
    </aside>
  )
}

function AuthField({ label, name, icon: Icon, error, hint, trailing, ...input }) {
  const id = `auth-${name}`
  const descriptions = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean)

  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-control">
        <Icon size={17} aria-hidden="true" />
        <input
          id={id}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={descriptions.length ? descriptions.join(' ') : undefined}
          {...input}
        />
        {trailing}
      </div>
      {hint && <p className="auth-field-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="auth-field-error" id={`${id}-error`}>{error}</p>}
    </div>
  )
}

export function AuthPage({ signup, notice, onAuthenticated, onNavigate }) {
  const heading = useRef(null)
  const [values, setValues] = useState({ name: '', email: '', password: '' })
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const alternative = signup ? '/sign-in' : '/sign-up'
  const submitLabel = signup ? 'Create account' : 'Sign in'
  const pendingLabel = signup ? 'Creating account…' : 'Signing in…'

  useEffect(() => {
    heading.current.focus({ preventScroll: true })
  }, [])

  function updateField(event) {
    const { name, value } = event.target
    setValues((previous) => ({ ...previous, [name]: value }))
    if (feedback?.fields?.[name]) {
      setFeedback((previous) => ({
        ...previous,
        fields: { ...previous.fields, [name]: undefined },
      }))
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return

    setFeedback(null)
    setBusy(true)
    const { name, email, password } = values
    const credentials = signup
      ? { name: name.trim(), email: email.trim(), password }
      : { email: email.trim(), password }

    try {
      const { user } = await authenticate(signup, credentials)
      onAuthenticated(user)
    } catch (error) {
      setFeedback({ message: error.message, fields: error.fields })
      setBusy(false)
    }
  }

  function changeAuthPage(event) {
    if (busy) {
      event.preventDefault()
      return
    }
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    onNavigate(alternative)
  }

  return (
    <div className="auth-shell">
      <AuthHeader />
      <main className="auth-layout">
        <section className="auth-panel" aria-labelledby="auth-title">
          <h1 id="auth-title" ref={heading} tabIndex={-1}>{signup ? 'Create your account' : 'Sign in to RoleTrack'}</h1>
          <p className="auth-intro">
            {signup ? 'Keep your job applications in a private workspace.' : 'Pick up where you left off in your job search.'}
          </p>
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <form className="auth-form" onSubmit={submit}>
            {feedback?.message && <p className="auth-error" role="alert">{feedback.message}</p>}
            <fieldset className="auth-fields" disabled={busy}>
              {signup && (
                <AuthField
                  label="Name"
                  name="name"
                  icon={UserRound}
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={values.name}
                  error={feedback?.fields?.name}
                  onChange={updateField}
                />
              )}
              <AuthField
                label="Email"
                name="email"
                icon={Mail}
                type="email"
                required
                maxLength={254}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={values.email}
                error={feedback?.fields?.email}
                onChange={updateField}
              />
              <AuthField
                label="Password"
                name="password"
                icon={LockKeyhole}
                type={showPassword ? 'text' : 'password'}
                required
                minLength={signup ? 15 : undefined}
                maxLength={128}
                autoComplete={signup ? 'new-password' : 'current-password'}
                autoCapitalize="none"
                spellCheck={false}
                value={values.password}
                error={feedback?.fields?.password}
                hint={signup ? 'Use at least 15 characters.' : undefined}
                onChange={updateField}
                trailing={
                  <button
                    type="button"
                    className="icon-button auth-password-toggle"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                }
              />
            </fieldset>
            <button className="button button--primary auth-submit" disabled={busy}>
              {busy ? pendingLabel : submitLabel}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
          <p className="auth-alternative">
            {signup ? 'Already have an account?' : 'New to RoleTrack?'}{' '}
            <a href={alternative} aria-disabled={busy || undefined} onClick={changeAuthPage}>
              {signup ? 'Sign in' : 'Create an account'}
            </a>
          </p>
        </section>
        <PipelinePreview />
      </main>
    </div>
  )
}

export function SessionScreen({ message, onRetry }) {
  return (
    <div className="auth-shell">
      <AuthHeader />
      <main className="session-screen">
        {message ? (
          <>
            <h1>Couldn’t check your session</h1>
            <p>{message}</p>
            <button className="button button--quiet" type="button" onClick={onRetry}>Try again</button>
          </>
        ) : <p role="status">Checking your session…</p>}
      </main>
    </div>
  )
}
