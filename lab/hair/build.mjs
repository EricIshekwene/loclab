// Builds the fast part of the growth engine: days.c (the days of one loc) into days.js. Needs clang 18 with wasm-ld.
//
//   node lab/hair/build.mjs
//
// The program is small, so it is kept as text inside days.js: nothing has to be fetched, in Node or in a browser.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
const here=fileURLToPath(new URL('.',import.meta.url)),dir=mkdtempSync(tmpdir()+'/days-')
try{
 // The same rules for numbers as for the strand solver: no merged multiply-add, no reordering.
 execFileSync('clang',['--target=wasm32','-std=c17','-O3','-ffp-contract=off','-fno-math-errno','-Wall','-Wextra','-msimd128','-mbulk-memory','-fno-builtin','-nostdlib','-Wl,--no-entry','-Wl,-z,stack-size=16384','-Wl,--max-memory=1073741824','-Wl,--strip-all','-o',dir+'/days.wasm','days.c'],{cwd:here,stdio:'inherit'})
 const bytes=readFileSync(dir+'/days.wasm');writeFileSync(here+'days.js',`// Made by build.mjs from days.c. Do not change by hand.\nconst text='${bytes.toString('base64')}'\nexport const module=new WebAssembly.Module(Uint8Array.from(atob(text),c=>c.charCodeAt(0)))\n`)
 console.log('days.js',bytes.length,'bytes of program')
}finally{rmSync(dir,{recursive:true})}
