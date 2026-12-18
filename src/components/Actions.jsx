import {useEffect,useState} from 'react'
import {api,post,human,when} from '../api'
import {Modal,useTask} from './UI'

const repository = {
  create:['title','body'],create_label:['label_name','color','description'],
  edit_label:['label_name','new_name','color','description'],delete_label:['label_name'],
  create_milestone:['title','body'],edit_milestone:['milestone_number','title','body','milestone_state'],
  delete_milestone:['milestone_number']
}
const batch = {
  close:['reason'],reopen:[],comment:['body'],add_labels:['labels'],remove_label:['labels'],
  assign:['assignees'],unassign:['assignees'],set_status:['status'],set_type:['issue_type'],
  set_milestone:['milestone_number'],clear_milestone:[],lock:[],unlock:[],pin:[],unpin:[],
  subscribe:[],unsubscribe:[],react:['reaction'],add_to_project:['project_id']
}
const single = {
  edit:['title','body'],edit_comment:['comment_id','body'],delete_comment:['comment_id'],
  pin_comment:['comment_id'],unpin_comment:['comment_id'],remove_reaction:['reaction_id'],
  transfer:['other_repository_id'],remove_from_project:['project_id','project_item_id'],
  reorder_child:['related_number','before_number'],delete_issue:[]
}
for(const verb of ['add','remove']) for(const kind of ['sub_issue','blocker','related']) single[verb+'_'+kind]=['related_number','other_repository_id']
const choices = {
  status:['Draft','Backlog','Todo','In progress','In review','Done','Not planned','Duplicate'],
  reason:['completed','not_planned','duplicate'],milestone_state:['open','closed'],
  reaction:['+1','-1','laugh','confused','heart','hooray','rocket','eyes']
}
const numeric = key=>key.endsWith('_number')||['comment_id','reaction_id','other_repository_id'].includes(key)

export function ActionForm({initial,issues,labels,actions,review,close}) {
  const task=useTask()
  const numbers=initial.issue_numbers
  const options=numbers.length ? numbers.length===1?{...batch,...single}:batch : repository
  const [values,update]=useState(initial)
  const [catalog,setCatalog]=useState(null)
  const action=values.action
  const fields=[...options[action]]
  if(values.reason==='duplicate'||values.status==='Duplicate') fields.push('related_number')
  const set=(key,v)=>update({...values,[key]:v})
  async function preview(){
    const body={action,issue_numbers:numbers}
    for (const k of fields) {
      const v=values[k]
      if (v===''&&action==='edit'&&k==='body') body.body=''
      else if(v!==undefined && v!==null && v!=='') body[k]=numeric(k)?Number(v):v
    }
    const plan=await api(actions+'/preview',body)
    review(plan)
  }
  const lookup=fields.includes('milestone_number')?'milestones':fields.includes('assignees')?'catalog/assignees':
    fields.includes('issue_type')?'catalog/types':fields.includes('project_id')?'catalog/projects':action==='create'?'catalog/templates':null
  return <Modal title="Prepare GitHub change" close={close} locked={!!task.busy}>
    {numbers.length>0&&<p>{numbers.map(n=>'#'+n).join(', ')}</p>}
    <label>Action<select aria-label="Action" value={action} onChange={e=>{
      const a=e.target.value
      const issue=issues.find(i=>i.number===numbers[0])
      update({action:a,...(a==='edit'?{title:issue.title,body:issue.body||''}:{})})
      setCatalog(null)
    }}>{Object.keys(options).map(a=><option key={a} value={a}>{human(a)}</option>)}</select></label>
    {fields.map(k=><label key={k}>{human(k)}
      {k==='body'?<textarea rows="5" value={values.body??''} onChange={e=>set(k,e.target.value)}/>:
       k==='labels'?<select aria-label="Labels" multiple={action==='add_labels'} value={action==='add_labels'?values.labels||[]:values.labels?.[0]||''}
          onChange={e=>set(k,Array.from(e.target.selectedOptions,o=>o.value))}>
          {action==='remove_label'&&<option value="" disabled>Select label</option>}
          {labels.map(l=><option key={l.id}>{l.name}</option>)}
       </select>:choices[k]?<select value={values[k]||''} onChange={e=>set(k,e.target.value)}>
          <option value="">Choose {human(k).toLowerCase()}</option>
          {choices[k].map(v=><option key={v} value={v}>{human(v)}</option>)}
       </select>:k==='assignees'?<input placeholder="GitHub logins separated by commas" defaultValue={(values[k]||[]).join(', ')}
          onChange={e=>set(k,e.target.value.split(',').map(s=>s.trim()).filter(Boolean))}/>:
       <input type={numeric(k)?'number':'text'} min={numeric(k)?1:undefined} value={values[k]??''} onChange={e=>set(k,e.target.value)}
         placeholder={k==='color'?'Six hex digits':k==='other_repository_id'&&action!=='transfer'?'Optional for same repository':''}/>}
    </label>)}
    {lookup && <button onClick={()=>task.run('Loading GitHub options',async()=>setCatalog(await api(actions+'/'+lookup)))}>List {lookup.split('/').pop()}</button>}
    {catalog && <pre>{JSON.stringify(catalog,null,2)}</pre>}
    {task.notice}
    <button className="primary" disabled={!!task.busy} onClick={()=>task.run('Preparing preview',preview)}>Preview change</button>
  </Modal>
}

export function Review({plan,close,actions,changed,readOnly}) {
  const task=useTask()
  const {selection,issues}=plan
  const [sent,setSent]=useState(false)
  const fields=Object.entries(selection).filter(([key,v])=>!['action','issue_numbers'].includes(key)&&v!=null&&(!Array.isArray(v)||v.length))
  async function confirm(){
    setSent(true)
    const history=await api(actions+'/confirm',{...selection,preview_id:plan.preview_id,confirm:true})
    changed(history)
  }
  return <Modal title="Review GitHub change" close={close} locked={!!task.busy}>
    <h3>{human(selection.action)} · {plan.repository}</h3>
    {issues.map(i=><div className="row" key={i.number}><span className="tag">#{i.number}</span><strong>{i.title}</strong><small>{i.state}</small></div>)}
    {fields.map(([k,v])=><div key={k}><small>{human(k)}</small><div className="prose">{Array.isArray(v)?v.join(', '):String(v)||'(clear)'}</div></div>)}
    {plan.destination&&<p>Destination · {plan.destination}</p>}
    {plan.related&&<p>Related issue · #{plan.related.number} {plan.related.title}</p>}
    {plan.comment&&<p>Original comment · {plan.comment.body}</p>}
    {plan.milestone&&<p>Milestone · {plan.milestone.title}</p>}
    {plan.resulting_state&&<p>Resulting state · {plan.resulting_state}</p>}
    <small>This updates GitHub. Approval expires {when(plan.expires_at)}.</small>
    {task.notice}
    {sent&&task.error&&<p>Check history and GitHub before requesting another preview.</p>}
    <div className="row end">
      <button disabled={!!task.busy} onClick={close}>Cancel</button>
      <button className="danger" disabled={readOnly||sent} onClick={()=>task.run('Applying change',confirm)}>Confirm on GitHub</button>
    </div>
  </Modal>
}

export function History({actions,review,readOnly}) {
  const [rows,setRows]=useState([])
  const [page,setPage]=useState(0)
  const task=useTask()
  useEffect(()=>{
    const timer=setTimeout(()=>task.run('Reading history',async()=>setRows(await api(actions+'/history?offset='+page*25))),0)
    return ()=>clearTimeout(timer)
  },[page])
  return <>
    <h2>Action history</h2>{task.notice}
    {!rows.length&&!task.busy&&<p>No confirmed changes here.</p>}
    {rows.map(h=><section key={h.preview.preview_id} className="panel inset stack">
      <div className="row apart"><b>{human(h.preview.selection.action)}</b><small>{when(h.confirmed_at)}</small></div>
      {h.results.map((r,i)=><div key={i} className="row wrap">
        {r.number && <strong>#{r.number} {h.preview.issues.find(v=>v.number===r.number)?.title}</strong>}
        <span className="tag">{r.status}</span>{r.detail}
        {r.undo && <button className="push" disabled={readOnly} onClick={()=>task.run('Preparing undo',async()=>{
          review(await post(actions+'/history/'+h.preview.preview_id+'/undo/'+r.number))
        })}>Review undo</button>}
      </div>)}
    </section>)}
    <div className="row"><button disabled={!page||!!task.busy} onClick={()=>setPage(page-1)}>Previous</button>
      <button disabled={rows.length<25||!!task.busy} onClick={()=>setPage(page+1)}>Next</button></div>
  </>
}
