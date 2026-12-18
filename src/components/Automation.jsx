import {useEffect,useState} from 'react'
import {api,put,permit,human,when} from '../api'
import {useTask} from './UI'

const blank={name:'',action:'close',label:'',days:'',value:''}

export default function Automation({work,model,actions,review,issues,readOnly}) {
  const path=work+'/automation'
  const [data,setData]=useState(null)
  const [draft,setDraft]=useState(null)
  const [rule,setRule]=useState(blank)
  const [pending,setPending]=useState([])
  const [attempts,setAttempts]=useState([])
  const [saved,setSaved]=useState(false)
  const task=useTask()
  async function load() {
    const [status,changes,history]=await Promise.all([api(path),api(path+'/review'),api(path+'/attempts')])
    setData(status);setDraft(status.settings);setPending(changes);setAttempts(history)
  }
  useEffect(()=>{const t=setTimeout(()=>task.run('Reading schedule',load),0);return ()=>clearTimeout(t)},[])
  if (!draft) return task.notice
  const change=values=>{setDraft({...draft,...values});setSaved(false)}
  function add() {
    const filters={state:rule.action==='reopen'?'closed':'open'}
    if(rule.label.trim()) filters.label=rule.label.trim()
    if(rule.days && rule.action!=='reopen') filters.stale_days=Number(rule.days)
    const next={name:rule.name.trim(),action:rule.action,filters}
    if(rule.action==='comment') next.body=rule.value
    if(rule.action.includes('assign')) next.assignees=[rule.value]
    if(rule.action.includes('label')) next.labels=[rule.value]
    change({rules:[...draft.rules,next]});setRule(blank)
  }
  async function save() {
    const body={...draft,confirm_automatic_writes:null}
    if(body.enabled && body.classify) {
      if(!body.classify.model) throw Error('Choose a model in AI settings first.')
      const {provider,model:name}=body.classify
      body.classify=permit({provider,model:name},'issue data on EVERY scheduled and manual sync until disabled')
      if(!body.classify) return
    } else if(!body.enabled && body.classify) body.classify=data.settings.classify
    if(body.enabled && body.rules.length) {
      const auto=body.rules.filter(r=>!['close','reopen'].includes(r.action))
      if(auto.length && (readOnly||!window.confirm('Allow recurring GitHub writes for '+auto.map(r=>r.name+' ('+human(r.action)+')').join(', ')+' on future matches without further prompts?'))) {
        if (readOnly) throw Error('Remove write rules to enable a read-only schedule.')
        return
      }
      body.confirm_automatic_writes=true
    }
    await put(path,body)
    await load();setSaved(true)
  }
  const stateChange=['close','reopen'].includes(rule.action)
  return <>
    <section className="panel inset stack">
      <div className="row apart"><h2>Scheduled sync</h2><small>Last run · {when(data.last_run)}</small></div>
      {data.error&&<p className="bad">{data.error}</p>}
      <div className="row wrap">
        <label className="check"><input type="checkbox" checked={draft.enabled} onChange={e=>change({enabled:e.target.checked})}/> Enabled</label>
        <label>Interval in minutes<input type="number" min="5" max="1440" value={draft.interval_minutes} onChange={e=>change({interval_minutes:Number(e.target.value)})}/></label>
        <label className="check"><input type="checkbox" checked={draft.realtime} onChange={e=>change({realtime:e.target.checked})}/> Webhook refresh</label>
      </div>
      <small>Schedules run while the app is open. Real-time refresh requires the separate GitHub webhook relay.</small>
      <div className="row wrap">
        <label className="check"><input type="checkbox" disabled={!draft.classify&&(model.provider==='rules'||!model.model||!draft.enabled)}
          checked={!!draft.classify} onChange={e=>change({classify:e.target.checked?model:null})}/>
          Classify after sync · {draft.classify?.model||(model.provider==='rules'?'Choose an AI model first':model.model)}</label>
        <select aria-label="Scheduled issue state" value={draft.state} onChange={e=>change({state:e.target.value})}>{['open','closed','all'].map(s=><option key={s} value={s}>{human(s)} issues</option>)}</select>
      </div>
      <h3>Rules</h3><p>Close and reopen always require review. Other enabled rules can write to GitHub automatically.</p>
      {draft.rules.map((r,i)=><div key={i} className="row apart">
        <div><b>{r.name} · {human(r.action)}</b>
          <small className="prose">{Object.entries(r.filters).filter(([,v])=>v!=null).map(([k,v])=>k+' = '+v).join(' · ')}</small>
          <p>{r.body||r.labels?.join(', ')||r.assignees?.join(', ')}</p></div>
        <button onClick={()=>change({rules:draft.rules.filter((_,k)=>i!==k)})}>Remove</button>
      </div>)}
      <details className="tools"><summary>Add rule</summary><div className="row wrap">
        <input placeholder="Rule name" value={rule.name} onChange={e=>setRule({...rule,name:e.target.value})}/>
        <select aria-label="Rule action" value={rule.action} onChange={e=>setRule({...rule,action:e.target.value,value:''})}>
          {['close','reopen','add_labels','remove_label','assign','unassign','comment'].map(k=><option key={k} value={k}>{human(k)}</option>)}
        </select>
        <input placeholder="Trigger label" value={rule.label} onChange={e=>setRule({...rule,label:e.target.value})}/>
        <input type="number" min="1" disabled={rule.action==='reopen'} placeholder="Days inactive"  value={rule.days} onChange={e=>setRule({...rule,days:e.target.value})}/>
        {!stateChange&&<input placeholder="Label, login or comment" value={rule.value} onChange={e=>setRule({...rule,value:e.target.value})}/>}
        <button disabled={!rule.name||!((rule.action!=='reopen'&&rule.days)||rule.label)||(!stateChange&&!rule.value)} onClick={add}>Add to schedule</button>
      </div></details>
      <div className="row wrap">
        <button onClick={()=>task.run('Previewing rules',async()=>setPending(await api(path+'/preview',{rules:draft.rules,max_actions:draft.max_actions})))}>Preview matches</button>
        <button disabled={!!task.busy} className="primary" onClick={()=>task.run('Saving schedule',save)}>Save schedule</button>
        {saved&&<span className="green">Schedule saved</span>}
      </div>
      {task.notice}
    </section>
    <h3>Review matches · {pending.length}</h3>
    {pending.map(r=>{
      const number=r.selection.issue_numbers[0]
      return <button disabled={readOnly} key={r.issue_id} onClick={()=>task.run('Preparing preview',async()=>review(await api(actions+'/preview',r.selection)))}>
        {r.rule} · {human(r.selection.action)} #{number} {issues.find(i=>i.number===number)?.title}</button>
    })}
    <h3>Automatic attempts</h3>
    {attempts.map(r=><div key={r.preview_id}>{when(r.started_at)} · {r.rule} · #{r.issue_number} · {r.status}</div>)}
    {!attempts.length&&<small>No automatic changes attempted.</small>}
  </>
}
