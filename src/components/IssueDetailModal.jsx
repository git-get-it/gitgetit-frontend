import {useEffect,useRef,useState} from 'react'
import {api,human,labelName,percent,permit,when} from '../api'
import {GithubLink,Modal,useTask} from './UI'
import {indexOptions} from './Settings'

export default function IssueDetailModal({issue,open,close,model,embedding,ai,base,work,form,actions,review,results,readOnly,classified,labels,showSettings}) {
  const n=issue.number
  const suffix='/issues/'+n
  const [comments,setComments]=useState([])
  const [text,setText]=useState('')
  const [advice,setAdvice]=useState(null)
  const [report,setReport]=useState(null)
  const [triaged,setTriaged]=useState(false)
  const [localOnly,setLocalOnly]=useState(false)
  const analysis=useRef(null)
  const controls=useRef(null)
  const rules=model.provider==='rules'||!model.model
  const offline={provider:'local',model:'tfidf-v1'}
  const [extra,setExtra]=useState(null)
  const [saved,setSaved]=useState(null)
  const [kind,setKind]=useState('sub_issues')
  const task=useTask()
  const result=results[n]
  const selection=(action,values={})=>({action,issue_numbers:[n],...values})
  const preview=(action,values)=>task.run('Preparing preview',async()=>review(await api(actions+'/preview',selection(action,values))))
  useEffect(()=>{
    const c=new AbortController()
    api('/cache'+base+suffix+'/comments',undefined,{signal:c.signal}).then(data=>setComments(data.comments))
      .catch(e=>{if(!c.signal.aborted)task.setError(e.message)})
    return ()=>c.abort()
  },[n])
  useEffect(()=>{
    if (task.busy||task.error) controls.current?.scrollIntoView({block:'nearest'})
    else if(report||triaged||advice) analysis.current?.scrollIntoView({block:'start'})
  },[report,triaged,task.busy,task.error,advice])

  function ask(mode,forceRules=false) {
    task.run('Analyzing issue',async()=>{
      if (mode==='advice'&&rules) return showSettings(true)
      const builtin=rules||forceRules
      const approved=builtin?{}:permit(model,mode==='advice'?'this issue, comments and possible assignee logins':'this issue and comments')
      if(!approved) return
      if(mode==='advice') return setAdvice(await api(work+suffix+'/advice',approved))
      setReport(null);setTriaged(false)
      const path=builtin?work+suffix+'/quick-triage':ai+suffix+'/triage'
      const data=await api(path+(result?'?force=true':''),approved)
      setReport({kind:'duplicates',matches:data.candidates,method:data.duplicate_method,threshold:data.threshold})
      setTriaged(builtin?'Built-in rules':model.model)
      setSaved(null)
      classified(n,data.classification)
    })
  }
  function similar(resolved,broader=false) {
    task.run(resolved?'Checking resolved issues':'Comparing cached issues',async()=>{
      const options=localOnly?offline:indexOptions(model,embedding)
      if (!options) return
      setReport(null)
      if (resolved) {
        const items=await api(work+suffix+'/resolved',options)
        setReport({kind:'fixes',matches:items})
      } else {
        const threshold=broader?(options.provider==='local'?0.15:0.6):undefined
        const data=await api(ai+suffix+'/duplicates',{...options,threshold,limit:10})
        setReport({kind:'duplicates',matches:data.candidates,method:data.index.model,threshold:data.threshold,broader})
      }
    })
  }
  const available=new Set(labels.map(l=>l.name))
  return <Modal title={'Issue #'+n} close={close}>
    <h2>{issue.title}</h2>
    <div className="row wrap"><b className={issue.state}>{human(issue.state)}</b>
      <small>{issue.user?.login} · {when(issue.created_at)}</small>
      <GithubLink url={issue.html_url}>View on GitHub</GithubLink>
    </div>
    <div className="row wrap">
      {issue.labels.map(l=><span className="tag" key={labelName(l)}>{labelName(l)}</span>)}
      {issue.assignees.map(a=><span key={a.login}>@{a.login}</span>)}
      {issue.milestone?.title} {issue.status}
    </div>
    <div className="prose">{issue.body||'No description provided.'}</div>
    <div className="row wrap">
      <button disabled={readOnly||!!task.busy} onClick={()=>preview(issue.state==='open'?'close':'reopen')}>{issue.state==='open'?'Close':'Reopen'} issue</button>
      <button disabled={readOnly} onClick={()=>form(selection('add_labels'))}>More actions</button>
      <button disabled={readOnly} onClick={()=>form(selection('edit',{title:issue.title,body:issue.body||''}))}>Edit</button>
    </div>
    <section ref={analysis} className="panel inset stack analysis">
      <div className="row apart"><h3>Issue triage</h3>
        <button onClick={()=>showSettings(true)}>{rules?'Built-in rules (offline)':model.model}</button>
      </div>
      <small>Estimate type, priority and severity, suggest labels and check for duplicates. No GitHub changes.</small>
      {triaged&&<div className="green" role="status">Triage saved locally with {triaged}.</div>}
      {result&&<>
        <div className="row wrap"><b>{human(result.category)}</b><span className={'tag '+result.priority}>{result.priority} priority</span>
          <span>Severity · {human(result.severity)}</span>{!result.reason.startsWith('Local rules')&&<small>{percent(result.confidence)} confidence</small>}</div>
        <p>{result.reason}</p>
        {!!result.labels.length&&<div className="row wrap">Suggested labels
          {result.labels.map(l=><button key={l} disabled={readOnly} onClick={()=>available.has(l)?preview('add_labels',{labels:[l]}):form({action:'create_label',label_name:l,issue_numbers:[]})}>
            {available.has(l)?'+ ':'Create '}{l}</button>)}</div>}
      </>}
      <div ref={controls} className="stack">
        <div className="row wrap">
          <button className="primary" disabled={!!task.busy} onClick={()=>ask('triage')}>{result?'Reclassify':'Run triage'}</button>
          <button disabled={!!task.busy} onClick={()=>similar(false)}>Find duplicates</button>
          <button disabled={!!task.busy} onClick={()=>similar(true)}>Similar fixes</button>
          <button disabled={!!task.busy} onClick={()=>ask('advice')}>{rules?'Set up AI replies':'Suggest reply'}</button>
        </div>
        {embedding.provider!=='local'&&<label className="check">
          <input type="checkbox" disabled={!!task.busy} checked={localOnly} onChange={e=>{setLocalOnly(e.target.checked);setReport(null)}}/>
          Use local search instead of {embedding.model||'the main model'}
        </label>}
        {task.notice}
        {task.error&&<div className="row wrap">
          <button onClick={()=>showSettings(true)}>Check AI settings</button>
          {!rules&&<button onClick={()=>ask('triage',true)}>Run with built-in rules</button>}
        </div>}
      </div>
      {report&&<div className="stack analysis-result" role="status">
        {report.matches===null?<p>Duplicate check unavailable. Try Find duplicates again.</p>:<>
          <b>{report.matches.length?report.matches.length+' '+(report.kind==='fixes'?(report.matches.length===1?'similar fix':'similar fixes'):(report.matches.length===1?'possible duplicate':'possible duplicates')):
            report.kind==='fixes'?'No matching completed issues.':'No likely duplicates found.'}</b>
          {report.method&&<small>{report.method} / {percent(report.threshold)} minimum similarity / open and closed issues</small>}
          {report.matches.map(m=><button key={m.issue_number} onClick={()=>open(m.issue_number)}>
            <span>#{m.issue_number} {m.title}<small>{m.state} {m.shared_terms?.length?' / '+m.shared_terms.join(', '):''}</small></span>
            <b>{percent(m.score??m.similarity)}</b>
          </button>)}
          {report.kind==='duplicates'&&!report.matches.length&&!report.broader&&
           <button disabled={!!task.busy} onClick={()=>similar(false,true)}>Try a broader search</button>}
        </>}
      </div>}
      {advice&&<>
        <p>{advice.summary}</p>
        {advice.missing_information.map((m,i)=><small key={i}>{m}</small>)}
        <p>{advice.suggested_assignee&&'@'+advice.suggested_assignee+' · '}{advice.rationale}</p>
        <div className="prose">{advice.draft_reply}</div>
        <button disabled={readOnly} onClick={()=>setText(advice.draft_reply)}>Use as comment draft</button>
      </>}
    </section>
    <details className="tools"><summary>Previous classifications</summary>
      <button onClick={()=>task.run('Loading classifications',async()=>setSaved(await api(ai+suffix+'/classifications')))}>Load saved predictions</button>
      {saved?.map(r=><p key={r.provider+r.model}>{r.provider} / {r.model} {r.stale?'(outdated)':''} ? {when(r.classified_at)} ? {r.result.category} ? {r.result.priority} ? {r.result.reason}</p>)}
      {saved?.length===0 && <p>No saved classifications.</p>}
    </details>
    <details className="tools"><summary>Relationships, projects and activity</summary>
      <div className="row wrap"><select value={kind} onChange={e=>{setKind(e.target.value);setExtra(null)}}>
        {['sub_issues','blocked_by','blocking','relates_to','timeline','reactions','projects'].map(k=><option key={k} value={k}>{human(k)}</option>)}
      </select>
      <button onClick={()=>task.run('Reading GitHub',async()=>{
        const url=['timeline','reactions','projects'].includes(kind)?suffix+'/'+kind:'/relationships/'+n+'?kind='+kind
        setExtra(await api(actions+url))
      })}>Load from GitHub</button></div>
      {extra&&<pre>{JSON.stringify(extra,null,2)}</pre>}
    </details>
    <h3>Comments · {comments.length}</h3>
    {comments.map(c=><div key={c.id} className="stack panel inset">
      <div className="row apart"><strong>{c.user?.login}</strong><small>{when(c.created_at)}</small>
        <button disabled={readOnly} onClick={()=>form(selection('edit_comment',{comment_id:c.id,body:c.body||''}))}>Edit comment</button></div>
      <small>Comment ID {c.id}</small>
      <div className="prose">{c.body}</div>
    </div>)}
    <textarea placeholder="Add a comment" aria-label="Comment" value={text} rows="3" onChange={e=>setText(e.target.value)}/>
    <button disabled={!!task.busy||readOnly||!text.trim()} onClick={()=>preview('comment',{body:text})}>Preview comment</button>
  </Modal>
}
