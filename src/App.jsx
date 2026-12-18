import {useEffect, useState} from 'react'
import {api,post} from './api'
import LoginPage from './components/LoginPage'
import WorkspacePage from './components/WorkspacePage'
import TitleBar from './components/TitleBar'

export default function App() {
  const [user,setUser] = useState(null)
  const [message,setMessage] = useState('')
  const [checking,setChecking] = useState(true)
  const [attempt,setAttempt] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    const read = path => api('/auth/github/' + path, undefined, {signal:ctrl.signal})
    const expired = () => {
      setUser(null)
      setMessage('Your GitHub session expired. Please sign in again.')
    }
    window.addEventListener('session-expired',expired)
    async function restore() {
      try {
        setChecking(true)
        setMessage('')
        const {status} = await read('session')
        if (status === 'connected') setUser(await read('me'))
        else if (status === 'expired') expired()
      } catch (e) {
        if (!ctrl.signal.aborted) setMessage(e.message)
      } finally {
        if (!ctrl.signal.aborted) setChecking(false)
      }
    }
    restore()
    return () => {
      ctrl.abort()
      window.removeEventListener('session-expired',expired)
    }
  },[attempt])

  async function logout() {
    await post('/auth/github/logout')
    setMessage('')
    setUser(null)
  }

  return <><TitleBar/>
    {user ? <WorkspacePage key={user.id} user={user} onLogout={logout}/> :
      <LoginPage checking={checking} message={message} retry={() => setAttempt(n=>n+1)} connected={setUser}/>}
  </>
}
