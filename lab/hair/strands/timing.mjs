// Times the solver on rubbed patches and prints the table of README.md: tried steps of 1 ms per second.
// Run: node lab/hair/strands/timing.mjs [hairs per side ...]   (needs clang; takes some minutes)
import {nativeRun} from './native.mjs'
import {patch} from './scenes.mjs'
import {strandSolver} from './solver.js'

const {open,reopen}=await strandSolver(),step=1e-3,sides=process.argv.slice(2).map(Number)
console.log('| hairs | nodes | contacts | rounds per step | refused steps | native, 1 thread | native, 4 threads | WebAssembly | 1 s of rubbing, 4 threads [s] |\n|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for(const side of sides.length?sides:[4,10,15,20]){
 // Roller down and a first bit of rubbing, natively because it is only the way to the start.
 const p=patch({side}),first=p.hold(open(p.scene));first.tool(0,{velocity:[0,0,-20]})
 const pressed=reopen(nativeRun(first.save(),{seconds:.063,step,threads:4}).bytes);pressed.tool(0,{velocity:[0,0,0]});p.rub(pressed)
 const start=nativeRun(pressed.save(),{seconds:.05,step,threads:4}).bytes,count=Math.max(20,Math.round(2e5/(side*side*p.nodes)))
 const [one,four]=[1,4].map(threads=>nativeRun(start,{count,step,threads}).report),s=reopen(start),before=s.state(),t0=performance.now()
 for(let k=0;k<count;k++)s.step(step)
 const web=count/(performance.now()-t0)*1e3,after=s.state(),refused=after.rejected-before.rejected
 // Real progress: here a refused step is tried again with a shorter one.
 const part=.05,real=nativeRun(start,{seconds:part,step,threads:4}).report
 console.log(`| ${side*side} | ${one.nodes} | ${one.contacts} | ${((after.rounds-before.rounds)/count).toFixed(0)} | ${refused} of ${count} | ${(count/one.wall).toFixed(1)} | ${(count/four.wall).toFixed(1)} | ${web.toFixed(1)} | ${(real.wall/part).toFixed(0)} |`)
}
