async function request(path, { body, ...options } = {}) {
  const unavailable = 'Unable to reach the tracker. Please try again.'
  let response
  try {
    response = await fetch(path, {
      ...options,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(unavailable)
  }

  if (response.status === 204) return

  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw Object.assign(new Error(result?.message || unavailable), {
      fields: result?.errors,
      status: response.status,
    })
  }

  return result
}

export function listApplications({ query, status, sort, signal }) {
  const params = new URLSearchParams({ sort })
  if (query.trim()) params.set('q', query.trim())
  if (status) params.set('status', status)

  return request(`/api/applications?${params}`, { signal })
}

export function saveApplication(id, application) {
  return request(id ? `/api/applications/${id}` : '/api/applications', {
    method: id ? 'PATCH' : 'POST',
    body: application,
  })
}

export function deleteApplication(id) {
  return request(`/api/applications/${id}`, { method: 'DELETE' })
}

export function getSession(signal) {
  return request('/api/auth/session', { signal })
}

export function authenticate(isSignup, values) {
  return request(isSignup ? '/api/auth/signup' : '/api/auth/signin', {
    method: 'POST',
    body: values,
  })
}

export function signOut() {
  return request('/api/auth/signout', { method: 'POST' })
}
