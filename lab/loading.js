// Keep the preserved WebGL drawing buffer intact while data is generated.
// A GPU fence signals completion without a synchronous readPixels stall.
export function loading(canvas,renderer){
 const $=id=>document.getElementById(id)
 const box=$('load'),bar=$('loadProgress'),title=$('loadTitle'),detail=$('loadDetail')
 let task=null,ready=Promise.resolve(true),resolve,failed=false
 const history=[]
 const stage=(name,description,done,total)=>{
  if(title.textContent!==name)title.textContent=name
  detail.textContent=description
  if(total){bar.max=total;bar.value=done}
  else bar.removeAttribute('value')
 }
 function block(busy){
  document.body.classList.toggle('loading',busy)
  canvas.setAttribute('aria-busy',String(busy))
  box.hidden=!busy
  for(const el of document.querySelectorAll('header,aside,#stage > :not(#load),#bottom'))el.inert=busy
 }
 function begin(label){
  if(task)return task.stats
  const start=performance.now()
  // Inert panels drop keyboard focus. Restore a slider only if focus
  // was lost during the render and the same control is still available.
  const focus=document.activeElement
  task={start,stats:{action:label},state:'build',slider:focus?.type==='range'?focus:null}
  ready=new Promise(r=>{resolve=r})
  block(true)
  $('loadPair').hidden=!!history.length||label!=='Building the full head'
  stage(label,'Preparing the model…')
  return task.stats
 }
 function progress(done,total){
  if(failed||!task)return

  stage('Building hair',done.toLocaleString()+' of '+total.toLocaleString()+' sections',done,total)
 }
 function assembled(){
  if(failed||!task)return
  task.stats.modelMs=performance.now()-task.start
  stage('Rendering the view','Preparing lighting and surfaces…')
  task.state='ready'
 }
 function finish(job){
  if(job!==task||failed)return
  job.stats.totalMs=performance.now()-job.start
  for(const [key,v] of Object.entries(job.stats))if(typeof v==='number')job.stats[key]=Math.round(v*10)/10
  history.push(job.stats)
  if(history.length>120)history.shift()
  $('loadPair').hidden=true
  block(false);task=null;resolve(true)
  if(job.slider?.isConnected&&document.activeElement===document.body&&!job.slider.disabled){
    job.slider.focus({preventScroll:true})
  }
 }
 function fail(e){
  if(failed)return
  console.error('LocLab render failed',e)
  failed=true;block(true)
  stage('The render stopped',e?.message||'Could not complete the model.')
  box.dataset.fail='true'
  $('loadRetry').hidden=false
  $('loadPair').hidden=document.body.dataset?.workspace==='pair'
  resolve?.(false)
 }
 function presented(){
  const job=task
  if(failed||!job||job.state!=='ready')return
  job.state='gpu'
  const gl=renderer.getContext()
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  gl.flush()
  stage('Rendering the view','Finishing the frame…')
  const poll=()=>{
   if(job!==task||failed)return
   if(gl.isContextLost()){fail(Error('The graphics context was lost.'));return}
   const status=fence?gl.clientWaitSync(fence,0,0):gl.WAIT_FAILED
   if(status===gl.TIMEOUT_EXPIRED){requestAnimationFrame(poll);return}
   if(fence)gl.deleteSync(fence)
   if(!fence||status===gl.WAIT_FAILED){fail(Error('The browser could not verify the rendered frame.'));return}
   requestAnimationFrame(()=>finish(job))
  }
  requestAnimationFrame(poll)
 }
 canvas.addEventListener('webglcontextlost',()=>fail(Error('Your browser ran out of graphics resources.')))
 $('loadRetry').onclick=()=>location.reload()
 $('loadPair').onclick=()=>location.assign('TwoLocs.html')
 return {begin,progress,assembled,presented,fail,get pending(){return task?.state==='build'},
  get busy(){return !!task||failed},get failed(){return failed},get ready(){return ready},
  get stats(){return task?.stats},history:()=>history.map(v=>({...v}))}
}
