import { useCallback, useEffect, useState } from 'react'
import { getSession, signOut } from './api.js'
import { Dashboard } from './App.jsx'
import { AuthPage, SessionScreen } from './components/AuthPage.jsx'

export function App() {
  const [path, setPath] = useState(() => window.location.pathname)
  const [session, setSession] = useState({ status: 'checking' })
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')

  const navigate = useCallback((destination, replace = false) => {
    if (window.location.pathname === destination) return
    if (replace) window.history.replaceState(null, '', destination)
    else window.history.pushState(null, '', destination)
    setPath(destination)
  }, [])

  useEffect(() => {
    function updatePath() {
      setPath(window.location.pathname)
    }
    window.addEventListener('popstate', updatePath)
    return () => window.removeEventListener('popstate', updatePath)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    getSession(controller.signal)
      .then(({ user }) => {
        if (!controller.signal.aborted) setSession({ status: 'ready', user })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setSession({ status: 'error', message: error.message })
      })
    return () => controller.abort()
  }, [attempt])

  const signup = path === '/sign-up'
  const destination = session.user ? '/' : signup ? '/sign-up' : '/sign-in'

  useEffect(() => {
    if (session.status !== 'ready') return
    if (path !== destination) navigate(destination, true)
    document.title = session.user
      ? 'RoleTrack | Job application tracker'
      : `${signup ? 'Create account' : 'Sign in'} | RoleTrack`
  }, [destination, navigate, path, session, signup])

  function completeAuthentication(user) {
    setSession({ status: 'ready', user })
    setNotice('')
    navigate('/', true)
  }

  const returnToSignIn = useCallback((message) => {
    setSession({ status: 'ready', user: null })
    setNotice(message)
    navigate('/sign-in', true)
  }, [navigate])

  const expireSession = useCallback(() => {
    returnToSignIn('Your session expired. Sign in again to continue.')
  }, [returnToSignIn])

  async function handleSignOut() {
    try {
      await signOut()
    } catch (error) {
      if (error.status !== 401) throw error
    }
    returnToSignIn('You’re signed out.')
  }

  function retrySession() {
    setSession({ status: 'checking' })
    setAttempt((value) => value + 1)
  }

  if (session.status !== 'ready') {
    return <SessionScreen message={session.message} onRetry={retrySession} />
  }

  if (session.user) {
    return <Dashboard user={session.user} onSignOut={handleSignOut} onSessionExpired={expireSession} />
  }

  return (
    <AuthPage
      key={signup ? 'signup' : 'signin'}
      signup={signup}
      notice={signup ? '' : notice}
      onAuthenticated={completeAuthentication}
      onNavigate={navigate}
    />
  )
}
