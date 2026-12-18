import {useEffect,useState} from 'react'
import {api,put,percent,when,human,labelName} from '../api'
import {Icon,useTask} from './UI'
import Topics from './Topics'
import {indexOptions} from './Settings'

const modes = {filter:'Filter text',search:'Similarity search',command:'Natural language',action:'Action command'}
const hints = {filter:'Filter cached issues',search:'Search by meaning or topic',command:'Resolve login crash issues',action:'Assign #12 to octocat'}
const colors = {bug:'#fd8179',feature:'#68dca0',docs:'#77b2fc',question:'#c89bff',unknown:'#e6bf73',unclassified:'#525961'}

export default function IssueList({issues,results,labels,open,model,embedding,ai,work,actions,readOnly,form,review}) {
  const [mode,setMode]=useState('filter')
  const [query,setQuery]=useState('')
  const [view,setView]=useState({state:'all'})
  const [views,setViews]=useState({})
  const [name,setName]=useState('')
  const [matches,setMatches]=useState(null)
  const [selected,select]=useState([])
  const [page,setPage]=useState(0)
  const [chart,setChart]=useState('category')
  const [analytics,setAnalytics]=useState(null)
  const task=useTask()
  useEffect(()=>{api(work+'/views').then(setViews).catch(e=>task.setError(e.message))},[work])

  const counts = {open:0,closed:0,critical:0}
  const categories = {}
  for (const i of issues) {
    const c=results[i.number]?.category||'unclassified'
    categories[c]=(categories[c]||0)+1
    counts[i.state]++
    if (i.state==='open'&&results[i.number]?.priority==='critical') counts.critical++
  }
  const segments=chart==='category'?categories:{open:counts.open,closed:counts.closed}
  const tint=k=>colors[k]||(k==='open'?'#68dca0':'#b891ff')
  const index=new Map(issues.map(i=>[i.number,i]))
  const filtered=matches ? matches.items.map(item=>({...index.get(item.issue_number),match:item})).filter(i=>i.number) : issues.filter(i=>{
    const ai=results[i.number]
    return (view.state==='all'||view.state===i.state) && (!view.priority||ai?.priority===view.priority) &&
      (!view.category||(ai?.category||'unclassified')===view.category) &&
      (!view.label||i.labels.some(l=>labelName(l)===view.label)) &&
      (!view.text||[i.title,i.body].join(' ').toLowerCase().includes(view.text.toLowerCase()))
  })
  const rows=filtered.slice(page*50,page*50+50)
  function reset(next={state:'all'}) {
    setView(next);setQuery(next.text||'');setMatches(null);select([]);setPage(0);setMode('filter');setAnalytics(null)
  }
  function change(values) {reset({...view,...values})}
  function show(items,description,closing=false) {
    setMatches({items,description,closing});setPage(0);select([]);setAnalytics(null)
  }
  function search(e) {
    e.preventDefault()
    task.run('Looking up issues',async()=>{
      if (mode==='filter') return change({text:query})
      if (mode==='action') return review(await api(ai+'/commands/action-preview',{command:query}))
      if (mode==='command') {
        const data=await api(ai+'/commands/preview',{command:query,limit:100})
        show(data.issues,data.total_count+' matches · '+data.skipped_unclassified+' unclassified skipped',data.requires_confirmation)
      } else {
        const options=indexOptions(model,embedding)
        if(options) show((await api(ai+'/search',{...options,query,limit:100})).results,'Ranked by similarity')
      }
    })
  }
  function groups() {
    task.run('Comparing issues',async()=>{
      const options=indexOptions(model,embedding)
      if(!options) return
      const data=await api(work+'/duplicate-groups',options)
      show(data.flatMap((group,k)=>group.map(n=>({issue_number:n,reasons:['Possible duplicate group '+(k+1)]}))),data.length+' suggested groups · Review before taking action')
    })
  }
  async function save() {
    const key=name.trim()
    if (!key || (views[key]&&!window.confirm('Replace the saved view “'+key+'”?'))) return
    const saved=await put(work+'/views/'+encodeURIComponent(key),view)
    setViews({...views,[key]:saved});setName('')
  }
  async function remove(key) {
    await api(work+'/views/'+encodeURIComponent(key),undefined,{method:'DELETE'})
    const next={...views};delete next[key];setViews(next)
  }
  async function download(format) {
    const file=await api(work+'/export/'+format,view,{file:true})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(file);a.download='issues.'+format;a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
  const localOnly=matches||view.category==='unclassified'
  return <>
    <section className="panel overview">
      <div className="stats">
        {[['All issues',issues.length,{state:'all'}],['Open',counts.open,{state:'open'}],['Closed',counts.closed,{state:'closed'}],['Critical',counts.critical,{state:'open',priority:'critical'}]].map(([label,value,filters])=>
          <button key={label} onClick={()=>reset(filters)}><span>{label}</span><b>{value}</b></button>)}
      </div>
      <div className="distribution">
        <div className="row apart"><strong>Issue breakdown</strong>
          <select aria-label="Group chart by" value={chart} onChange={e=>setChart(e.target.value)}><option value="category">Category</option><option value="state">Resolution</option></select>
        </div>
        <div className="bar">{Object.entries(segments).map(([key,n])=>n>0&&<button title={human(key)+' · '+n} key={key} style={{flex:n,background:tint(key)}} onClick={()=>reset({state:'all',[chart]:key})}/>)}</div>
        <div className="row wrap legend">{Object.entries(segments).map(([key,n])=><button key={key} onClick={()=>reset({state:'all',[chart]:key})}><i className="dot" style={{background:tint(key)}}/>{human(key)} {n}</button>)}</div>
      </div>
    </section>
    <Topics work={work} issues={issues} active={matches?.topic} onSelect={g=>{
      reset()
      if (g) setMatches({topic:g.name,items:g.numbers.map(issue_number=>({issue_number})),description:g.name+' / '+g.numbers.length+' issues'})
    }}/>
    <div className="row apart wrap"><h2>Issue explorer</h2><div className="row wrap">
      <button disabled={!!task.busy} onClick={groups}>Duplicate groups</button>
      <button disabled={readOnly} onClick={()=>form({action:'create_label',issue_numbers:[]})}>Manage labels & milestones</button>
      <button className="primary" disabled={readOnly} onClick={()=>form({action:'create',issue_numbers:[]})}>+ New issue</button>
    </div></div>
    <form className="row wrap" onSubmit={search}>
      <select aria-label="Search mode" value={mode} onChange={e=>{reset();setMode(e.target.value)}}>
        {Object.entries(modes).map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
      <input className="grow" aria-label="Search issues" placeholder={hints[mode]} value={query} onChange={e=>{
        if(mode==='filter') change({text:e.target.value})
        else setQuery(e.target.value)
      }}/>
      <button disabled={!!task.busy||(!query.trim()&&mode!=='filter')}><Icon name="search"/>{mode==='action'?'Preview':'Search'}</button>
      <button type="button" onClick={()=>reset()}>Reset</button>
    </form>
    {matches ? <div className="notice">{matches.description}{matches.closing?' · Select issues to preview closing them.':''}</div> :
    <div className="row wrap">
      {[['state',['all','open','closed']],['category',Object.keys(colors)],['priority',['critical','high','medium','low','unknown']],['label',labels.map(l=>l.name)]].map(([key,options])=>
        <select key={key} aria-label={human(key)} value={view[key]||''} onChange={e=>change({[key]:e.target.value||null})}>
          {key!=='state' && <option value="">Any {key}</option>}
          {options.map(o=><option key={o} value={o}>{key==='label'?o:o==='all'?'All states':human(o)}</option>)}
        </select>)}
      <small>{filtered.length} results</small>
    </div>}
    <details className="tools">
      <summary>Saved views, analytics and export</summary>
      <div className="row wrap">
        {Object.keys(views).map(k=><div className="row" key={k}><button onClick={()=>reset(views[k])}>{k}</button>
          <button aria-label={'Delete view '+k} onClick={()=>task.run('Removing view',()=>remove(k))}>×</button></div>)}
      </div>
      {localOnly ? <p>Reset results to save or export repository filters.</p> :
        <div className="row wrap">
          <input placeholder="View name" value={name} onChange={e=>setName(e.target.value)}/>
          <button disabled={!name.trim()} onClick={()=>task.run('Saving',save)}>Save filters</button>
          <button onClick={()=>task.run('Loading analytics',async()=>setAnalytics(await api(work+'/analytics',view)))}>Analyze</button>
          {['csv','json'].map(f=><button key={f} onClick={()=>task.run('Exporting',()=>download(f))}>Export {f.toUpperCase()}</button>)}
        </div>}
      {analytics && <p>{analytics.total} issues · {analytics.comments} comments · {analytics.mean_hours_to_close??'—'} mean hours to close · {Object.keys(analytics.assignees).length} assignees</p>}
    </details>
    {task.notice}
    {!!selected.length && <div className="row wrap"><b>{selected.length} selected</b>
      <button onClick={()=>form({issue_numbers:selected,action:matches?.closing?'close':'add_labels'})}>{matches?.closing?'Review closure':'Bulk actions'}</button>
      <button onClick={()=>select([])}>Clear selection</button></div>}
    <div className="panel list">
      {!!rows.length && <div className="row listhead">
        <input type="checkbox" disabled={readOnly} aria-label="Select visible issues" checked={rows.every(i=>selected.includes(i.number))} onChange={e=>select(e.target.checked?rows.map(i=>i.number):[])}/>
        <strong>{filtered.length} issues</strong><small className="push">Most recent classification</small>
      </div>}
      {rows.map(i=>{
        const result=results[i.number]
        return <div className="row issue" key={i.number}>
          <input type="checkbox" disabled={readOnly} checked={selected.includes(i.number)} aria-label={'Select #'+i.number} onChange={e=>select(e.target.checked?[...selected,i.number]:selected.filter(n=>n!==i.number))}/>
          <button className="issuebtn" onClick={()=>open(i.number)}>
            <span className={i.state}><Icon name={i.state==='open'?'issue':'closed'} size={19}/></span>
            <span className="grow">
              <strong>{i.title}</strong>
              <small>#{i.number} · {i.state} · {i.user?.login||'Unknown author'} · {when(i.updated_at)}</small>
              {i.match && !matches.topic && <small className="green">{i.match.reasons?.join(' · ')||percent(i.match.score)+' similarity'}</small>}
            </span>
            <span className="row wrap tags">
              {i.labels.slice(0,2).map(l=><span className="tag" key={labelName(l)}>{labelName(l)}</span>)}
              {result && <span className={'tag '+result.priority}>{result.category} · {result.priority}</span>}
              <Icon name="comment"/>{i.comments}
            </span>
          </button>
        </div>
      })}
      {!rows.length && <div className="empty">No issues match this view.</div>}
    </div>
    {filtered.length>50 && <div className="row"><button disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>Page {page+1}<button disabled={(page+1)*50>=filtered.length} onClick={()=>setPage(page+1)}>Next</button></div>}
  </>
}
