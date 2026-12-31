// Builds the strand solver. Needs clang 18 with wasm-ld; no libraries.
//
//   node lab/hair/strands/build.mjs            strands.wasm (checked in) and the native program
//   node lab/hair/strands/build.mjs --native   only the native program, .cache/strands (not checked in)
//
// Both come from strands.c with the same rules for numbers: no merged multiply-add, no reordering.
import {execFileSync} from 'node:child_process'
import {mkdirSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const here=fileURLToPath(new URL('.',import.meta.url))
const rules=['-std=c17','-O3','-ffp-contract=off','-fno-math-errno','-Wall','-Wextra','-Wno-unused-function']

/** Builds the native program.
 * @returns {string} path of the program
 * @equation none
 * @source clang manual
 * @limits built for x86-64 processors with AVX2; `machine` can name another one
 */
export function buildNative(machine=process.arch==='x64'?['-march=x86-64-v3']:[]){
 mkdirSync(here+'.cache',{recursive:true})
 execFileSync('clang',[...rules,...machine,'-o','.cache/strands','cli.c','-lpthread'],{cwd:here,stdio:'inherit'})
 return here+'.cache/strands'
}

/** Builds strands.wasm.
 * @returns {string} path of the module
 * @equation none
 * @source clang and wasm-ld manuals
 * @limits needs a browser with 128-bit WebAssembly SIMD (all since 2023)
 */
export function buildWasm(out='strands.wasm'){
 execFileSync('clang',['--target=wasm32','-msimd128','-mbulk-memory','-fno-builtin','-nostdlib','-Wno-psabi',...rules,
  '-Wl,--no-entry','-Wl,-z,stack-size=262144','-Wl,--initial-memory=16777216','-Wl,--max-memory=4294967296','-Wl,--strip-all','-o',out,'strands.c'],{cwd:here,stdio:'inherit'})
 return here+out
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const made=[buildNative()];if(!process.argv.includes('--native'))made.push(buildWasm())
 for(const file of made)console.log(file,statSync(file).size,'bytes')
}
