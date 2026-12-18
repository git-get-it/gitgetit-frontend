export async function api(path, body, { method, signal, file } = {}) {
  let response
  try {
    response = await fetch(path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), cache: 'no-store', signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Cannot reach the local API. Restart GitGetIt and try again.')
  }
  if (!response.ok) {
    const { detail } = await response.json().catch(() => ({}))
    const message = Array.isArray(detail) ? detail.map(e => e.msg).join(' · ') : detail
    const error = new Error(message || 'Request failed (' + response.status + ')')
    error.status = response.status
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-expired'))
    throw error
  }
  return file ? response.blob() : response.json()
}

export const post = path => api(path, undefined, { method: 'POST' })
export const put = (path, body) => api(path, body, { method: 'PUT' })
export const when = stamp => stamp ? new Date(stamp).toLocaleString([], {dateStyle:'medium', timeStyle:'short'}) : 'Never'
export const percent = n => Math.round(n * 100) + '%'
export const labelName = item => typeof item === 'string' ? item : item.name
export const human = value => value.replaceAll('_',' ').replace(/^./, c => c.toUpperCase())
export const active = job => ['queued','running','cancelling'].includes(job?.status)
export const defaults = {rules:'rules-v1', ollama:'', openai:'gpt-4o-mini', gemini:'gemini-3.5-flash-lite', claude:'claude-haiku-5-5', openrouter:'openrouter/free'}

export function permit(model, description) {
  if (model.provider === 'rules' || model.provider === 'local' || model.provider === 'ollama') return model
  if (!window.confirm('Send ' + description + ' to ' + model.provider + ' (' + model.model + ')? Usage charges may apply.')) return null
  return { ...model, ['confirm_send_to_' + model.provider]: true }
}
