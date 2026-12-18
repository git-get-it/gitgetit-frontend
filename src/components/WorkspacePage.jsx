import {useEffect,useState,useRef} from 'react'
import {api,post,when,active,defaults,human} from '../api'
import {Brand,Icon,GithubLink,useTask} from './UI'
import IssueList from './IssueList'
import IssueDetailModal from './IssueDetailModal'
import {ActionForm,Review,History} from './Actions'
import {Settings,Jobs} from './Settings'
import Automation from './Automation'

export default function WorkspacePage({user,onLogout}) {
  const [repos,setRepos] = useState([])
  const [selected,select] = useState('')
  const [install,setInstall] = useState('')
  const [cached,setCached] = useState({})
  const [model,setModel] = useState(()=>{
    const provider=localStorage.getItem('provider.'+user.id) || 'rules'
    return {provider,model:localStorage.getItem('model.'+user.id)||defaults[provider]}
  })
  const [embedding,setEmbedding] = useState({provider:'local',model:'tfidf-v1'})
  const [settings,showSettings] = useState(false)
  const [syncing,setSyncing] = useState(false)
  const {run,busy,notice,setError} = useTask()

  async function load(signal) {
    const get = path => api(path,undefined,{signal})
    const choice=await window.electronAPI?.workspaceChoice(user.id)
    if (choice?.provider&&choice.model&&Object.hasOwn(defaults,choice.provider)) {
      setModel({provider:choice.provider,model:choice.model})
    }
    const [snapshot,pref] = await Promise.all([get('/cache/repositories'),get('/ai/embeddings/settings')])
    const byId = Object.fromEntries(snapshot.repositories.map(r=>[r.id,r]))
    setCached(byId);setEmbedding(pref)
    let available
    try {
      available = (await get('/github/repositories')).repositories
    } catch(e) {
      if (!signal?.aborted) {
        setRepos(snapshot.repositories)
        select(String(snapshot.repositories[0]?.id||''))
      }
      throw e
    }
    setRepos(available)
    const preferred = String(choice?.repo||localStorage.getItem('repo.'+user.id))
    const first = available.find(r=>String(r.id)===preferred)||available.find(r=>r.has_issues)||available[0]
    select(String(first?.id||''))
    const installations = await get('/github/installations')
    setInstall(installations.install_url)
  }
  useEffect(()=>{
    const ctrl = new AbortController()
    // Defer until the mount survives React's development lifecycle check.
    const t=setTimeout(()=>run('Loading repositories',()=>load(ctrl.signal)),0)
    return ()=>{clearTimeout(t);ctrl.abort()}
  },[])
  const repo = repos.find(r=>String(r.id)===selected)
  const save = async (m,emb)=>{
    await window.electronAPI?.workspaceChoice(user.id,m)
    setModel(m);setEmbedding(emb)
    localStorage.setItem('provider.'+user.id,m.provider)
    localStorage.setItem('model.'+user.id,m.model)
    showSettings(false)
  }
  return <>
    <header className="top"><Brand/><div className="row">
      <button disabled={!!busy} onClick={()=>showSettings(true)}>AI settings</button>
      <span className="user">@{user.login}</span>
      <button disabled={!!busy||syncing} onClick={()=>run('Logging out',onLogout)}><Icon name="logout"/> Logout</button>
    </div></header>
    <main className="workspace stack">
      <div className="row apart">
        <div className="row wrap">
          <Icon name="repo" size={23}/>
          <select className="reposelect" aria-label="Repository" value={selected} disabled={!!busy||syncing} onChange={e=>{
            select(e.target.value);localStorage.setItem('repo.'+user.id,e.target.value)
            window.electronAPI?.workspaceChoice(user.id,{repo:Number(e.target.value)}).catch(e=>setError(e.message))
          }}>
            {!repos.length && <option value="">No repositories</option>}
            {repos.map(r=><option key={r.id} value={r.id}>{r.full_name}{r.private?' · Private':''}</option>)}
          </select>
          <button title="Refresh repository list" aria-label="Refresh repository list" disabled={!!busy||syncing} onClick={()=>run('Refreshing repositories',()=>load())}><Icon name="sync"/></button>
        </div>
        <GithubLink url={install}>Manage GitHub App access</GithubLink>
      </div>
      {notice}
      {!repo && !busy && <section className="empty"><h2>Connect a repository</h2><p>Grant the GitHub App access to a repository, then refresh the list.</p></section>}
      {repo && <Repository key={repo.id} {...{repo,model,embedding,setSyncing,showSettings}}
        cached={cached[repo.id]} remember={item=>setCached(prev=>({...prev,[repo.id]:item}))}/>}
    </main>
    {settings && <Settings {...{user,model,embedding,save}} close={()=>showSettings(false)}/>}
  </>
}

function Repository({repo,model,embedding,showSettings,setSyncing,cached,remember}) {
  const [snapshot,setSnapshot] = useState(null)
  const [tab,setTab] = useState('Issues')
  const [issue,setIssue] = useState(null)
  const [form,setForm] = useState(null)
  const [plan,setPlan] = useState(null)
  const [outcome,setOutcome] = useState(null)
  const [jobs,setJobs] = useState([])
  const [revision,bump] = useState(0)
  const [quota,setQuota] = useState(null)
  const [scheduleNote,setScheduleNote]=useState('')
  const lastScheduled = useRef(undefined)
  const task = useTask()
  const generation = useRef(0)
  const base='/repositories/'+repo.id
  const work='/workspace'+base, ai='/ai'+base, actions='/github'+base+'/actions'
  const queue=ai+'/triage/jobs'
  const readOnly=repo.archived||['none','read'].includes(repo.app_issues_permission)
  const blocked=!repo.has_issues||repo.app_issues_permission==='none'
  const currentJob=jobs.find(active)

  async function refresh() {
    const version=++generation.current
    const [data,results,labels,history] = await Promise.all([
      api('/cache'+base+'/issues'), api(work+'/classifications'), api('/cache'+base+'/labels'),api(queue)
    ])
    if (version!==generation.current) return
    setSnapshot({issues:data.issues,results,labels:labels.labels})
    setJobs(history)
    bump(n=>n+1)
  }
  useEffect(()=>{
    const t=setTimeout(()=>{if(cached) task.run('Opening local snapshot',refresh)},0)
    return ()=>{clearTimeout(t);generation.current++}
  },[])
  useEffect(()=>{
    if (!currentJob) return
    let disposed=false
    const t=setTimeout(async ()=>{
      try {
        const history=await api(queue)
        if(disposed) return
        setJobs(history)
        if(!history.some(active)) await refresh()
      } catch(e) { if(!disposed) task.setError(e.message) }
    },2000)
    return ()=>{disposed=true;clearTimeout(t)}
  },[jobs])

  useEffect(()=>{
    if (!cached) return
    const controller=new AbortController()
    async function checkSchedule() {
      if (document.hidden) return
      try {
        const status=await api(work+'/automation',undefined,{signal:controller.signal})
        if (!status.settings.enabled) {setScheduleNote(''); lastScheduled.current=null; return}
        setScheduleNote(status.error || 'Scheduled sync every '+status.settings.interval_minutes+' min')
        if (lastScheduled.current!==undefined && status.last_run && lastScheduled.current!==status.last_run && !task.busy) {
          if (issue||form||plan) return
          await refresh()
          if (!status.error) remember({...repo,last_synced_at:status.last_run})
        }
        lastScheduled.current=status.last_run
      } catch(e) {if(!controller.signal.aborted) setScheduleNote(e.message)}
    }
    checkSchedule()
    const t=setInterval(checkSchedule,15000)
    return ()=>{controller.abort();clearInterval(t)}
  },[work,!!cached,issue,form,plan,task.busy,tab])

  async function sync() {
    setSyncing(true)
    try {
      const result=await post('/github/repos/'+repo.full_name.split('/').map(encodeURIComponent).join('/')+'/sync')
      remember({...repo,last_synced_at:result.last_synced_at})
      await refresh()
    } finally {setSyncing(false)}
  }
  function changed(history) {
    setOutcome(history)
    setIssue(null);setPlan(null);setForm(null);setTab('Issues')
    task.run('Refreshing saved issues',refresh)
  }
  const context={repo,model,embedding,showSettings,readOnly,base,work,ai,actions,queue,jobs,setJobs,refresh,revision,
    classified:(number,result)=>setSnapshot(current=>({...current,results:{...current.results,[number]:result}})),
    open:setIssue,form:setForm,review:setPlan,...snapshot}
  const detail=snapshot?.issues.find(i=>i.number===issue)
  return <>
    <div className="row apart wrap">
      <div className="row wrap muted"><span className={'dot '+(cached?'online':'')}/>{cached?'Last sync '+when(cached.last_synced_at):'No local snapshot'}
        {readOnly && <span className="tag">Read only</span>}
        {scheduleNote&&<small>{scheduleNote}</small>}
      </div>
      <div className="row">
        {cached && <button disabled={!!task.busy} onClick={()=>task.run('Checking quota',async()=>{
          const limits=await api(actions+'/catalog/rate_limit')
          const core=limits.resources.core
          setQuota(core.remaining+' / '+core.limit+' API calls left')
        })}>{quota||'API limits'}</button>}
        {cached && <button disabled={!!task.busy} onClick={()=>task.run('Loading snapshot',refresh)}>Reload cache</button>}
        <button className="primary" disabled={!!task.busy||blocked} onClick={()=>task.run('Syncing issues and comments',sync)}><Icon name="sync"/> Sync repository</button>
      </div>
    </div>
    {task.notice}
    {blocked && <div className="notice bad">Enable issues and grant the GitHub App access to this repository.</div>}
    {outcome && <div className="notice" role="status">
      <div className="row apart"><strong>{human(outcome.preview.selection.action)} · GitHub results</strong>
        <button className="icon" onClick={()=>setOutcome(null)} aria-label="Dismiss results"><Icon name="close"/></button></div>
      {outcome.results.map((r,i)=><div key={i}>{r.number?'#'+r.number+' · ':''}{r.status} {r.detail}</div>)}
      <small>Sync for the latest labels, comments and GitHub metadata.</small>
    </div>}
    {!snapshot && !task.busy && !blocked && <section className="empty"><Icon name="repo" size={30}/><h2>Ready to sync {repo.name}</h2><p>Fetch issues, labels and comments to start triage.</p></section>}
    {snapshot && <>
      <nav>{['Issues','Triage','Automation','History'].map(name=><button key={name} className={tab===name?'active':''} onClick={()=>setTab(name)}>{name}
        {name==='Issues' && <span>{snapshot.issues.length}</span>}
        {name==='Triage' && currentJob && <i className="dot online"/>}</button>)}</nav>
      {tab==='Issues' && <IssueList {...context} key={'list-'+revision}/>}
      {tab==='Triage' && <Jobs {...context}/>}
      {tab==='History' && <History {...context}/>}
      {tab==='Automation' && <Automation {...context}/>}
      {detail && <IssueDetailModal key={'detail-'+detail.number} {...context} issue={detail} close={()=>setIssue(null)}/>}
      {form && <ActionForm {...context} initial={form} close={()=>setForm(null)}/>}
      {plan && <Review {...context} plan={plan} close={()=>setPlan(null)} changed={changed}/>}
    </>}
  </>
}
