import {useEffect,useState} from 'react'
import {api,post,when} from '../api'
import {useTask} from './UI'

export default function Topics({work,issues,active,onSelect}) {
  const [data,setData]=useState(null)
  const [expanded,setExpanded]=useState(false)
  const task=useTask()
  const url=work+'/topics'
  useEffect(()=>{
    const ctrl=new AbortController()
    async function load() {
      const stored=await api(url,undefined,{signal:ctrl.signal})
      // Once enabled, rebuild only when the synced topic inputs have changed.
      const current=stored.status==='stale' ? await post(url) : stored
      if (!ctrl.signal.aborted) setData(current)
    }
    const timer=setTimeout(()=>task.run('Loading topics',load),0)
    return ()=>{ctrl.abort();clearTimeout(timer)}
  },[url])
  const saved=!!data?.created_at
  function group() {
    task.run('Grouping issues on this device',async()=>{
      setData(await post(url))
      if(active) onSelect(null)
    })
  }
  const items=data?.groups||[]
  return <section className="panel topics stack">
    <div className="row apart wrap">
      <div><h3>Topics</h3>
        <small>{saved?(data.status==='cached'?'Loaded from cache':'Saved locally')+' · '+when(data.created_at):
          'Group issues by subject using titles, labels and descriptions. No API key needed.'}</small>
      </div>
      <button disabled={!!task.busy||!issues.length} onClick={group}>{saved?'Regroup issues':'Categorize issues'}</button>
    </div>
    {task.notice}
    {saved&&<div className="row wrap">
      <button aria-pressed={!active} onClick={()=>onSelect(null)}>All topics <span>{issues.length}</span></button>
      {items.slice(0,expanded?undefined:8).map(g=><button key={g.name} aria-pressed={active===g.name}
        onClick={()=>onSelect(active===g.name?null:g)}>{g.name} <span>{g.numbers.length}</span></button>)}
      {items.length>8&&<button className="link" onClick={()=>setExpanded(!expanded)}>{expanded?'Show fewer':'Show all '+items.length}</button>}
    </div>}
  </section>
}
