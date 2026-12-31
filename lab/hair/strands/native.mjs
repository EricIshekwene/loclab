// Runs a scene with the native program (Node only): the same numbers as in the browser, with threads.
import {spawnSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildNative} from './build.mjs'

const here=fileURLToPath(new URL('.',import.meta.url)),program=here+'.cache/strands'

/** Path of the native program; builds it when it is missing or older than its source.
 * @returns {string} path
 * @equation none
 * @source this folder
 * @limits needs clang
 */
export function nativeProgram(){
 const age=file=>existsSync(file)?statSync(file).mtimeMs:0
 return age(program)>Math.max(age(here+'strands.c'),age(here+'cli.c'))?program:buildNative()
}

/** Runs a saved scene natively.
 * @param {Uint8Array} bytes - scene from `save()` [none]
 * @param {object} plan - {seconds or count, step, threads} [s or none, s, none]
 * @returns {object} {bytes, report}: the scene afterwards for `reopen`, counters and time
 * @equation none
 * @source cli.c
 * @limits the call waits until the run is over
 */
export function nativeRun(bytes,{seconds,count,step=1e-3,threads=1}){
 const folder=mkdtempSync(join(tmpdir(),'strands-')),from=join(folder,'in'),to=join(folder,'out')
 try{
  writeFileSync(from,bytes)
  const plan=count?['steps',from,to,'--count',String(count)]:['run',from,to,'--seconds',String(seconds)]
  const run=spawnSync(nativeProgram(),[...plan,'--step',String(step),'--threads',String(threads)],{encoding:'utf8'})
  if(run.error)throw run.error
  if(!run.stdout.trim())throw new Error(run.stderr||`the native program ended with ${run.status??run.signal}`)
  return {bytes:new Uint8Array(readFileSync(to)),report:JSON.parse(run.stdout.trim().split('\n').at(-1))}
 }finally{rmSync(folder,{recursive:true,force:true})}
}
