// Only committed values enter the simulation. Drafts never trigger WebGL work.
import React,{memo,useLayoutEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {createPortal,flushSync} from 'react-dom'

const patterns=['Aligned','Staggered','Uneven']
function Lock({name,title,locked,toggle}){
 const hint=(locked?'Unlock ':'Lock ')+title+' for randomization'
 return <button type="button" className={locked?'lock on':'lock'} aria-pressed={locked}
   data-lock={name} aria-label={hint} title={hint} onClick={()=>toggle(name)}>
   <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
    <path d={locked?'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3':'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0 M12 14v3'}/>
   </svg>
 </button>
}

// React's onChange also fires for intermediate thumb positions. Use native
// change for the expensive commit, and local input state for the live preview.
const Setting=memo(function Setting({spec,value,locked,actions}){
 const {k,title,min,max,step,unit}=spec
 const number=useRef(null),slider=useRef(null)
 const [draft,setDraft]=useState(String(value))
 useLayoutEffect(()=>{
  const a=number.current,b=slider.current
  setDraft(String(value))
  function commit({target}){
   if(!target.value||!target.validity.valid){
    setDraft(String(value))
    actions.notify('Choose '+min+'–'+max+' in steps of '+step)
    return
   }
   setDraft(String(target.valueAsNumber))
   if(value!==target.valueAsNumber)actions.update(k,target.valueAsNumber)
  }
  a.addEventListener('change',commit)
  b.addEventListener('change',commit)
  return ()=>{a.removeEventListener('change',commit);b.removeEventListener('change',commit)}
 },[value,spec,actions])
 const preview=draft===''?value:Math.min(max,Math.max(min,Number(draft)))
 function key(e){
  if(e.key==='Escape'){
   e.currentTarget.value=String(value)
   setDraft(String(value))
   e.currentTarget.blur()
  }else if(e.key==='Enter')e.currentTarget.blur()
 }
 return <div className="field">
  <div className="row"><label htmlFor={k}>{title}</label>
   <Lock name={k} title={title} locked={locked} toggle={actions.toggle}/>
   <div className="entry"><input ref={number} id={k+'Num'} type="number" aria-label={title+' value'}
    min={min} max={max} step={step} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={key}/>{unit}</div>
  </div>
  <input ref={slider} id={k} type="range" min={min} max={max} step={step}
   aria-valuetext={preview+' '+unit} value={preview} onChange={e=>setDraft(e.target.value)}
   style={{'--fill':(preview-min)/(max-min)*100+'%'}}/>
 </div>
})

function EditTogether({current,fields,actions,close}){
 const modal=useRef(null)
 const [draft,set]=useState(()=>Object.fromEntries([...fields.map(f=>f.k),'pattern'].map(k=>[k,String(current[k])])))
 const change=k=>e=>set({...draft,[k]:e.target.value})
 const patch=Object.fromEntries(Object.entries(draft).filter(([k,v])=>v!==''&&Number(v)!==current[k]).map(([k,v])=>[k,Number(v)]))
 const count=Object.keys(patch).length
 const resets='pattern' in patch||'count' in patch
 useLayoutEffect(()=>{
  const dialog=modal.current
  dialog.showModal()
  return ()=>dialog.close()
 },[])
 function submit(e){
  e.preventDefault()
  if(!count||!e.currentTarget.reportValidity())return
  if(actions.batch(patch))close()
 }
 return createPortal(<dialog id="batchEditor" ref={modal} onCancel={close} aria-labelledby="editTitle" aria-describedby="editDescription">
  <form onSubmit={submit}>
   <div className="row">
    <h2 id="editTitle">Edit together</h2>
    <button type="button" className="plain" aria-label="Close editor" onClick={close}>×</button>
   </div>
   <p id="editDescription">Adjust several settings and render once. Undo restores them together.</p>
   <div className="draft-grid">
    {fields.map(({k,title,min,max,step,unit})=>
     <label key={k} htmlFor={'batch-'+k} className={k in patch?'modified':''}>
      {title}<span>
       <input id={'batch-'+k} type="number" required min={min} max={max} step={step}
        onChange={change(k)} value={draft[k]}/>{unit}
      </span>
     </label>)}
    <label htmlFor="batch-pattern" className={'pattern' in patch?'modified':''}>Part pattern
     <select id="batch-pattern" value={draft.pattern} onChange={change('pattern')}>
      {patterns.map((name,i)=><option key={name} value={i}>{name}</option>)}
     </select>
    </label>
   </div>
   {resets&&<p className="grid-warning" role="status">This resets the crown pair and clears individual overrides.</p>}
   <div className="row draft-actions">
    <output aria-live="polite">{count===1?'1 change':count+' changes'}</output>
    <button type="button" id="cancelEdits" onClick={close}>Cancel</button>
    <button id="applyEdits" className="primary" disabled={!count}>Apply once</button>
   </div>
  </form>
 </dialog>,document.body)
}

function Settings({current,locks,groups,stages,actions}){
 const [editing,edit]=useState(false)
 const fields=name=>groups[name].map(spec=><Setting key={spec.k} spec={spec} value={current[spec.k]}
   locked={locks.has(spec.k)} actions={actions}/>)
 return <>
  <div className="row">
   <h2>Growth stage <Lock name="stage" title="growth stage" locked={locks.has('stage')} toggle={actions.toggle}/></h2>
   <button id="editTogether" type="button" onClick={()=>edit(true)} aria-haspopup="dialog">
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
     <path d="M2 5h3m4 0h9M2 14h9m4 0h3"/><circle cx="7" cy="5" r="2"/><circle cx="13" cy="14" r="2"/>
    </svg>Edit together
   </button>
  </div>
  <div id="stages" role="group" aria-label="Growth stage">
   {stages.map((name,i)=><button key={name} className={current.stage===i?'on':''} aria-pressed={current.stage===i}
     onClick={()=>actions.update('stage',i)}>
     <svg aria-hidden="true" viewBox="0 0 28 32" fill="none" stroke="currentColor" strokeLinecap="round">
      {[0,1,2].map(j=><path key={j} strokeWidth={1.8+i*.29} d={'M'+(6+8*j)+' 3 q-4 3 -1 7 t0 '+(4+i*3+j%2*2)}/>)}
     </svg>{name}
   </button>)}
  </div>
  <div className="fields" id="maincontrols">{fields('maincontrols')}</div>
  <div className="row"><label htmlFor="pattern">Part pattern</label>
   <Lock name="pattern" title="part pattern" locked={locks.has('pattern')} toggle={actions.toggle}/>
   <select id="pattern" value={patterns[current.pattern]} onChange={e=>actions.update('pattern',e.target.selectedIndex)}>
    {patterns.map(name=><option key={name}>{name}</option>)}
   </select>
  </div>
  <p>Changing the count or pattern clears individual overrides. Undo restores them.</p>
  <details><summary>Material &amp; damping</summary><div className="fields" id="physical">{fields('physical')}</div></details>
  {createPortal(fields('varcontrols'),document.getElementById('varcontrols'))}
  {createPortal(fields('headcontrols'),document.getElementById('headcontrols'))}
  {editing&&<EditTogether current={current} fields={[...groups.maincontrols,...groups.headcontrols]}
    actions={actions} close={()=>edit(false)}/>}
 </>
}

// The renderer owns the canonical model. React subscribes to settings only,
// so camera frames and physics ticks do not cause component updates.
export function mountSettings(node,fields,stages,actions){
 const root=createRoot(node),groups={}
 for(const field of fields)(groups[field.group]??=[]).push(field)
 const keys=['pattern','stage',...fields.map(f=>f.k)]
 let last
 return (values,locks)=>{
  const current=Object.fromEntries(keys.map(k=>[k,values[k]]))
  const stamp=JSON.stringify([current,[...locks].sort()])
  if(stamp===last)return
  flushSync(()=>root.render(<Settings current={current} locks={new Set(locks)}
   groups={groups} stages={stages} actions={actions}/>))
  last=stamp
 }
}
