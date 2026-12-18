import {useEffect,useState} from 'react'
import {api,post} from '../api'
import {Brand,Icon} from './UI'

export default function LoginPage({checking,message,retry,connected}) {
  const [flow,setFlow] = useState(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [seconds,setSeconds] = useState(0)
  const [copied,setCopied] = useState(false)

  async function start() {
    setError('')
    setBusy(true)
    setCopied(false)
    try {
      const result = await post('/auth/github/login')
      setSeconds(result.expires_in)
      setFlow({...result, expires: Date.now()+result.expires_in*1000})
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (!flow) return
    const controller = new AbortController()
    const signal = controller.signal
    const read = path => api('/auth/github/'+path,undefined,{signal})
    let timer
    function end(msg) {
      setError(msg)
      setFlow(null)
    }
    const tick = setInterval(() => {
      const left = Math.ceil((flow.expires-Date.now())/1000)
      setSeconds(Math.max(0,left))
      if (left<=0) end('Your code expired. Request a new one.')
    },1000)
    async function poll() {
      try {
        const {status} = await read('status/'+encodeURIComponent(flow.flow_id))
        if (status==='connected') {
          const profile = await read('me')
          if (!signal.aborted) { clearInterval(tick); connected(profile) }
          return
        }
        if (status!=='pending') {
          end(({denied:'GitHub access was denied.',expired:'Your code expired. Request a new one.'})[status] || 'GitHub could not verify this sign-in.')
          return
        }
        setError('')
      } catch (e) {
        if (signal.aborted) return
        if (e.status && e.status<500) return end(e.message)
        setError(e.message+' Retrying…')
      }
      if (!signal.aborted) timer = setTimeout(poll, flow.interval*1000)
    }
    timer = setTimeout(poll, flow.interval*1000)
    return () => {controller.abort();clearTimeout(timer);clearInterval(tick)}
  },[flow,connected])

  async function cancel() {
    setFlow(null)
    setBusy(true)
    try { await post('/auth/github/logout'); setError('') }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  return <main className="login">
    <section className="art" style={{'--art':'url("./login_bg.jpg")','--logo':'url("./logo.png")'}}>
      <Brand/>
      <div className="caption"><span className="eyebrow"><i/> GitHub issue triage</span>
      <h1>Find the issues<br/>that need you<span>.</span></h1></div>
    </section>
    <section className="sign">
      <div className="signin">
        <Brand/>
        <div className="gitmark"><Icon name="github" size={36}/></div>
        <h2>{flow?'Verify your device':'Sign in with GitHub'}</h2>
        {flow ? <>
          <p>Enter this one-time code on GitHub and approve access. This window will update automatically.</p>
          <div className="code">
            <strong>{flow.user_code}</strong>
            <button onClick={async () => {
              try {await navigator.clipboard.writeText(flow.user_code);setCopied(true)}
              catch {setError('Select the code and copy it manually.')}
            }}>{copied?'Copied':'Copy'}</button>
          </div>
          <a className="btn primary wide" target="_blank" rel="noreferrer" href={flow.verification_uri}>Open GitHub <Icon name="external"/></a>
          <div className="row apart"><small role="status">Waiting for approval · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</small>
            <button className="link" disabled={busy} onClick={cancel}>Cancel</button></div>
        </> : <>
          <p>Connect your account to review issues, find duplicates and manage your repositories.</p>
          <button className="primary wide" onClick={start} disabled={busy||checking}>
            <Icon name="github" size={19}/>{checking?'Restoring session…':busy?'Connecting…':'Continue with GitHub'}
          </button>
          <small className="explain">You’ll get a one-time code to enter in your browser.</small>
        </>}
        {(error || (!flow && message)) && <div className="notice bad" role="alert">{error||message}
          {!flow && <button className="link" onClick={()=>{setError('');retry()}}>Retry session</button>}</div>}
        <div className="privacy"><Icon name="lock"/><span>GitGetIt stores your GitHub session in your system’s credential vault.</span></div>
      </div>
    </section>
  </main>
}
