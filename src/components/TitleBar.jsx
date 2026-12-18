import {useState,useEffect} from 'react'
import AboutModal from './AboutModal'

export default function TitleBar() {
  const api = window.electronAPI
  const [max,setMax] = useState(false)
  const [about,setAbout] = useState(false)
  useEffect(() => {
    if (!api) return
    api.isMaximized().then(setMax)
    return api.onMaximizedChange(setMax)
  },[api])
  if (!api) return null
  return <header className="titlebar">
    <button onClick={() => setAbout(!about)}>About</button>
    <span>GitGetIt</span>
    <div>
      <button aria-label="Minimize" onClick={api.minimize}>─</button>
      <button aria-label={max?'Restore':'Maximize'} onClick={api.toggleMaximize}>{max?'❐':'□'}</button>
      <button className="close" aria-label="Close window" onClick={api.close}>×</button>
    </div>
    {about && <AboutModal close={()=>setAbout(false)}/>}
  </header>
}
