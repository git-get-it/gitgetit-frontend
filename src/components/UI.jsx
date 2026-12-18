import {useEffect, useRef, useState} from 'react'

export function Brand() {
  return <div className="brand"><img src="./logo.png" alt=""/>GitGetIt</div>
}

const paths = {
  github:'M12 .3a12 12 0 0 0-3.8 23.38c.6.11.82-.26.82-.58v-2.24c-3.34.73-4.04-1.42-4.04-1.42-.55-1.4-1.34-1.77-1.34-1.77-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .1-.78.41-1.31.76-1.61-2.67-.31-5.47-1.34-5.47-5.94 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.53.11-3.18 0 0 1.01-.32 3.3 1.23 1.92-.54 4.06-.54 6 0 2.28-1.55 3.29-1.23 3.29-1.23.65 1.65.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.63-5.48 5.93.43.37.81 1.1.81 2.22v3.32c0 .32.22.7.82.58A12 12 0 0 0 12 .3Z',
  external:'M14 4h6v6M20 4L10 14M10 5H4v15h15v-6',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  sync:'M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5M4 14a8 8 0 0 0 14 4l3-3m0 5v-5h-5',
  issue:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  closed:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  comment:'M4 4h16v12H9l-5 4z',
  logout:'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  repo:'M5 5a2 2 0 0 1 2-2h12v18H7a2 2 0 0 1 0-4h12M5 5v14M9 7v4',
  bolt:'M14 2 4 14h7l-1 8 10-13h-7z',
  close:'M5 5l14 14M5 19 19 5'
}
export function Icon({name,size=16}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" stroke={name==='github'?'none':'currentColor'} strokeWidth="1.8" fill={name==='github'?'currentColor':'none'} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}

export function Modal({title, children, close, locked=false}) {
  const ref = useRef()
  useEffect(()=>{
    const dialog = ref.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();if(!locked) close()}}>
    <div className="row apart modalhead"><h2>{title}</h2>
      <button className="icon" aria-label="Dismiss" disabled={locked} onClick={close}><Icon name="close"/></button>
    </div>
    <div className="stack inset">{children}</div>
  </dialog>
}

export function GithubLink({url,children}) {
  return /^https:\/\/github\.com\//.test(url) ? <a href={url} target="_blank" rel="noreferrer">{children} <Icon name="external" size={13}/></a> : null
}

export function useTask() {
  const [busy,setBusy] = useState('')
  const [error,setError] = useState('')
  const lock = useRef(false)
  async function run(name, action) {
    if (lock.current) return
    lock.current=true
    setBusy(name);setError('')
    try {return await action()}
    catch (e) {setError(e.message)}
    finally {lock.current=false;setBusy('')}
  }
  return {run,busy,error,setError, notice: error ? <div role="alert" className="notice bad">{error}</div> :
    busy ? <div role="status" className="notice">{busy}…</div> : null}
}
