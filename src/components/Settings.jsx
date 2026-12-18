import {useEffect,useState} from 'react'
import {api,put,post,active,defaults,human,permit,when} from '../api'
import {Modal,useTask,Icon} from './UI'

export function indexOptions(main,embedding) {
  if (embedding.use_main_model) {
    if(main.provider!=='ollama'||!main.model) throw Error('Choose a compatible Ollama model or a fixed embedding in AI settings.')
    return {main_model:main}
  }
  return permit(embedding,'uncached repository issues, comments and your search query')
}

export function Settings({user,model,embedding,close,save}) {
  const [provider,choose]=useState(model.provider)
  const [name,setName]=useState(model.model)
  const [embed,setEmbed]=useState(embedding)
  const [choices,setChoices]=useState([{provider:'local',model:'tfidf-v1'}])
  const [local,setLocal]=useState([])
  const [status,setStatus]=useState('')
  const [info,setInfo]=useState('')
  const task=useTask()
  const current={provider,model:name.trim()}
  useEffect(()=>{
    api('/ai/ollama/models').then(list=>{setLocal(list)}).catch(()=>setInfo('Ollama is offline. Start it to use local models.'))
    api('/ai/embeddings/models').then(d=>setChoices([...d.models,...d.openai_models,...d.gemini_models,...d.openrouter_models]))
      .catch(e=>task.setError(e.message))
  },[])
  function test() {
    const body=permit(current,'a sample issue for this connection test')
    if(body) task.run('Testing connection',async()=>{
      setStatus('')
      await api('/ai/providers/check',body)
      setStatus(current.model+' is ready.')
    })
  }
  function configure(p) {
    task.run('Waiting for the credential vault',async()=>{
      const saved=await window.electronAPI.configureKey(p,user.id)
      setStatus(saved?'Saved the '+p+' key in your system vault.':'')
    })
  }
  const keyProviders=[...new Set([provider,embed.provider])].filter(p=>p&&!['rules','local','ollama'].includes(p))
  const optionKey=c=>c.use_main_model?'main':c.provider+'/'+c.model
  const options=[...new Map([...choices,{use_main_model:true},embed].map(c=>[optionKey(c),c])).values()]
  return <Modal title="AI settings" close={close} locked={!!task.busy}>
    <p>Choose a model for classification and issue advice. Browsing and syncing work without AI.</p>
    <div className="row wrap">
      <label>Provider<select aria-label="Provider" value={provider} onChange={e=>{choose(e.target.value);setStatus('');setName(defaults[e.target.value]||local[0]||'')}}>
        {Object.keys(defaults).map(p=><option key={p} value={p}>{({rules:'Built-in rules (offline)',openai:'OpenAI',claude:'Claude',gemini:'Gemini',ollama:'Ollama · local',openrouter:'OpenRouter'})[p]}</option>)}
      </select></label>
      {provider!=='rules'&&<label className="grow">Model<input value={name} list="installed" onChange={e=>{setName(e.target.value);setStatus('')}} placeholder="Model ID"/></label>}
      <datalist id="installed">{provider==='ollama' && local.map(n=><option key={n} value={n}/>)}</datalist>
    </div>
    {provider==='rules'&&<small>Built-in rules classify issues on this device without a key. Choose an AI model for contextual analysis, reply drafts and scheduled classification.</small>}
    {provider==='ollama'&&info&&<small>{info}</small>}
    <label>Search and duplicate model
      <select value={optionKey(embed)} onChange={e=>setEmbed(options.find(c=>optionKey(c)===e.target.value))}>
        {options.map(c=><option key={optionKey(c)} value={optionKey(c)}>{c.use_main_model?'Use compatible Ollama classification model':c.provider+' · '+c.model}</option>)}
      </select>
    </label>
    <small>Automatic triage compares issues locally. Cloud search can send uncached repository content after you approve.</small>
    {keyProviders.map(p=>window.electronAPI?.configureKey?
      <button key={p} onClick={()=>configure(p)} disabled={!!task.busy}><Icon name="lock"/> Save or replace {p} key</button>:
      <p key={p}>In the backend environment, run <code>python -m app.ai.configure_{p}</code> to store your key.</p>)}
    {status && <div className="notice">{status}</div>}
    {task.notice}
    <div className="row end">
      {provider!=='rules'&&<button disabled={!name.trim()||!!task.busy} onClick={test}>Test connection</button>}
      <button className="primary" disabled={!!task.busy||!name.trim()} onClick={()=>task.run('Saving settings',async()=>{
        await put('/ai/embeddings/settings',embed)
        await save(current,embed)
      })}>Save settings</button>
    </div>
  </Modal>
}

export function Jobs({work,queue,jobs,setJobs,refresh,model,embedding,showSettings,ai,open}) {
  const [state,setState]=useState('open')
  const [force,setForce]=useState(false)
  const [details,setDetails]=useState(null)
  const [indexed,setIndexed]=useState('')
  const task=useTask()
  function start(job) {
    if (!job&&!model.model) return showSettings(true)
    const approved=permit(job?{provider:job.provider,model:job.model}:model,
      'issue titles, bodies and comments for '+(job?'failed and pending':state)+' issues')
    if (!approved) return
    task.run('Queuing triage',async()=>{
      const path=job?'/'+job.job_id+'/retry':'?state='+state+'&force='+force
      const next=approved.provider==='rules'
        ? await post(work+'/quick-triage'+(job?'?retry='+job.job_id:path))
        : await api(queue+path,approved)
      setJobs([next,...jobs])
    })
  }
  async function inspect(job,offset=0) {
    const url=queue+'/'+job.job_id
    const [info,rows]=await Promise.all([api(url),api(url+'/results?offset='+offset)])
    setDetails({info,rows,offset})
  }
  return <>
    <section className="panel inset stack">
      <div className="row apart"><h2>Run triage</h2><button onClick={()=>showSettings(true)}>{model.provider==='rules'?'Built-in rules (offline)':model.model?model.provider+' · '+model.model:'Choose AI model'}</button></div>
      <p>Run triage checks for duplicates, estimates issue type, priority and severity, and suggests labels. Results are saved locally. GitHub stays unchanged.</p>
      {model.provider==='rules'&&<small>Built-in rules use keywords and leave unclear fields unknown. Select a model in AI settings for deeper analysis.</small>}
      <div className="row wrap">
        <select aria-label="Issues to classify" value={state} onChange={e=>setState(e.target.value)}>{['open','closed','all'].map(s=><option key={s} value={s}>{human(s)} issues</option>)}</select>
        <label className="check"><input type="checkbox" checked={force} onChange={e=>setForce(e.target.checked)}/> Reclassify unchanged issues</label>
        <button className="primary push" disabled={!!task.busy||jobs.some(active)} onClick={()=>start()}><Icon name="bolt"/> Run triage</button>
      </div>
      <div className="row wrap">
        <button disabled={!!task.busy} onClick={()=>task.run('Building index',async()=>{
          const options=indexOptions(model,embedding)
          if(!options) return
          const r=await api(ai+'/embeddings',options)
          setIndexed(r.model+' · '+r.generated+' indexed · '+r.reused+' reused')
        })}>Refresh search index</button><small>{indexed||embedding.model||'Uses your Ollama model'}</small>
      </div>
    </section>
    {task.notice}
    <div className="row apart"><h2>Recent jobs</h2><button onClick={()=>task.run('Refreshing',refresh)}>Refresh</button></div>
    {!jobs.length && <p>No triage jobs yet.</p>}
    {jobs.map(job=><section className="panel inset stack" key={job.job_id}>
      <div className="row apart wrap"><strong>{job.model} · {human(job.status)}</strong><small>{when(job.created_at)}</small></div>
      <progress max={job.total||1} value={job.total-job.pending}/>
      <div>{job.total} total · {job.classified} classified · {job.cached} reused · {job.pending} pending · {job.failed} failed</div>
      {job.error&&<div className="notice bad">{job.error} <button onClick={()=>showSettings(true)}>Check AI settings</button></div>}
      <div className="row">
        <button onClick={()=>task.run('Loading results',()=>inspect(job))}>Job details</button>
        {active(job)?<button disabled={job.status==='cancelling'} onClick={()=>task.run('Stopping',async()=>{await post(queue+'/'+job.job_id+'/cancel');await refresh()})}>Cancel job</button>:
          !!(job.failed+job.pending)&&<button onClick={()=>start(job)}>Retry remaining</button>}
      </div>
    </section>)}
    {details && <Modal title="Triage results" close={()=>setDetails(null)}>
      {task.notice}
      {details.info.failures.map(f=><p key={f.issue_number} className="bad">#{f.issue_number} · {f.error}</p>)}
      {details.rows.map(r=><button key={r.issue_number} onClick={()=>open(r.issue_number)}>#{r.issue_number} · {r.classification.category} · {r.classification.priority} · {r.candidates?.length??'—'} possible duplicates</button>)}
      <div className="row"><button disabled={!details.offset} onClick={()=>task.run('Loading',()=>inspect(details.info,details.offset-50))}>Previous</button>
        <button disabled={details.rows.length<50} onClick={()=>task.run('Loading',()=>inspect(details.info,details.offset+50))}>Next</button></div>
    </Modal>}
  </>
}
