// Tables for the written guide of the scalp, made from the code itself, so the guide cannot drift away from it.
// Run: node lab/scalp/guide.mjs           prints everything as Markdown
//      node lab/scalp/guide.mjs limits    prints one part: numbers, regions, assumptions, limits or sources
// A module that is not written yet, does not load or lists no limits is named in the text. Nothing is left out in silence.
// docs.test.mjs checks that every number, every region value and every limit arrives here.
import {readFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

/** What this guide fills in, shortens or cannot see.
 * @returns {object[]} [{id, where, what, why, effect, evidence}] [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this file only
 */
export const limits=[
 {id:'guide-broken',where:'load',what:'A module that stops with an error while it loads has no rows in the tables.',
  why:'The guide has to work while modules are being written.',effect:'Its name and its error are printed instead.',evidence:'assumption'},
 {id:'guide-tools',where:'load',what:'Only the .js modules are read. This file, docs.test.mjs and preview.mjs keep their own lists of limits.',
  why:'They are tools and never touch a number of the model.',effect:'Their limits stand at the top of those files.',evidence:'assumption'},
 {id:'guide-first',where:'parameterTables, regionCells',what:'A number shows the people and the page of its first research row.',
  why:'Some numbers rest on six rows.',effect:'The other rows are in the table of sources.',evidence:'assumption'},
 {id:'guide-words',where:'assumptionList',what:'An assumption inside a measured number, a derived number or a law is found by the word "assumption" or "assumed".',
  why:'Notes and source lines are free text.',effect:'An assumption in other words is missing from the list of assumptions. It still stands in its own row or block.',evidence:'assumption'},
 {id:'guide-names',where:'regionCells',what:'A layer without a name in this file is shown with its name in the code.',
  why:'The tables have to show a new layer at once.',effect:'The reader may meet a word from the code.',evidence:'assumption'}
]

/** The modules that belong to the scalp, from numbers to pictures.
 * @returns {string[]} file names [none]
 * @equation none, bookkeeping
 * @source scalp plan, section 4
 * @limits none
 */
export const planned=['evidence.js','regions.js','follicle.js','skin.js','cap.js','strand.js','bundle.js','ledger.js','geometry.js','skin-material.js','shader-chunks.js','index.js','pieces.js']

const layerNames={whole:'All soft tissue over the bone',horn:'Horn layer',epidermis:'Outer skin (epidermis)',dermis:'Dermis',fat:'Fat',galea:'Galea',
 loose:'Loose layer',lining:'Bone lining',muscle:'Muscle',skull:'Skull',slide:'Free slide over the bone'}
const hairColumns=[['factor','Hair density over the back of the head','ratio'],['units','Hair groups','per cm2'],['angle','Exit angle of straighter hair','deg'],['direction','Direction: out, front, up','none']]
const sureness=`How sure a number is, in three words. **measured**: someone measured this quantity. **derived**: computed from measurements, and the note says how.
**assumption**: chosen by the builders, because nobody measured it.`
const noNumbers='`evidence.js` is not there or does not load, so its numbers are missing here.'

/** Loads every module of a folder, one by one.
 * @param {URL} [folder] - place to look in, with a slash at the end; this folder unless given [none]
 * @returns {Promise<object>} {modules:[{name, text, exports}], missing:[name], broken:[{name, error}]} [none]
 * @equation none, bookkeeping
 * @source plan section 0 rule 1: whatever is left out has to be named
 * @limits guide-broken, guide-tools
 */
export async function load(folder=new URL('./',import.meta.url)){
 const names=readdirSync(folder).filter(name=>name.endsWith('.js')).sort()
 const modules=[],broken=[]
 for(const name of names){
  const place=new URL(name,folder)
  try{modules.push({name,text:readFileSync(place,'utf8'),exports:await import(place)})}
  catch(error){broken.push({name,error:String(error)})}
 }
 return {modules,missing:planned.filter(name=>!names.includes(name)),broken}
}

/** Finds what the module of numbers exports.
 * @param {object} loaded - result of load [none]
 * @returns {object|undefined} exports of evidence.js, or undefined when it is not there [none]
 * @equation none, bookkeeping
 * @source plan section 4: every number lives in evidence.js
 * @limits none
 */
function numbersOf(loaded){
 return loaded.modules.find(({name})=>name==='evidence.js')?.exports
}

/** Puts a text on one line and switches off the signs that a Markdown table would swallow. Code between backticks keeps its signs.
 * @param {string|number} text - words or a number for one cell [none]
 * @returns {string} the same words [none]
 * @equation none, bookkeeping
 * @source GitHub Flavored Markdown 0.29, sections 4.10 (tables) and 6.1 (backslash)
 * @limits none
 */
function safe(text){
 return String(text).replace(/\s+/g,' ').replace(/`[^`]*`|[<*]/g,found=>found.length>1?found:'\\'+found).replaceAll('|','\\|') // not a limit: a longer find is code
}

/** Draws one Markdown table.
 * @param {string[]} heads - titles of the columns [none]
 * @param {Array[]} rows - one list of words or numbers per row [none]
 * @returns {string} the table [none]
 * @equation none, bookkeeping
 * @source GitHub Flavored Markdown 0.29, section 4.10
 * @limits none
 */
function table(heads,rows){
 return [heads,heads.map(()=>'---'),...rows].map(row=>`| ${row.map(safe).join(' | ')} |`).join('\n')
}

/** Writes a source as a link that a reader can open.
 * @param {object} entry - number or research row [none]
 * @param {string} entry.source - authors, journal and year [none]
 * @param {string} entry.url - address of the page [none]
 * @returns {string} Markdown link [none]
 * @equation none, bookkeeping
 * @source CommonMark 0.31, section 6.3 (links)
 * @limits none
 */
function link({source,url}){
 return `[${source.replace(/[[\]]/g,'\\$&')}](${url.replaceAll('(','%28').replaceAll(')','%29')})`
}

/** Writes the range of a number.
 * @param {number} [low] - lowest value [unit of the number]
 * @param {number} [high] - highest value [unit of the number]
 * @returns {string} "low to high", or words when there is no range [unit of the number]
 * @equation none, bookkeeping
 * @source own wording
 * @limits none
 */
function span(low,high){
 if(low===undefined)return 'none given' // not a limit: words
 return low===high?'one value':`${low} to ${high}`
}

/** Tables of all numbers, one per group of the panel: value, range, unit, how sure, who was measured and where to read it.
 * @param {object} loaded - result of load [none]
 * @returns {string} Markdown [none]
 * @equation none, bookkeeping
 * @source `evidence` and `groups` of evidence.js
 * @limits guide-first
 */
export function parameterTables(loaded){
 const source=numbersOf(loaded)
 if(!source)return noNumbers // not a limit: says what is missing
 const all=Object.values(source.evidence),byKind=Object.groupBy(all,entry=>entry.kind)
 const parts=['## Every number and where it comes from',sureness,`${all.length} numbers: ${Object.entries(byKind).map(([kind,entries])=>`${entries.length} ${kind}`).join(', ')}.`]
 for(const [group,entries] of Object.entries(Object.groupBy(Object.entries(source.evidence),([,entry])=>entry.group))){
  const rows=[]
  for(const [key,entry] of entries){
   const {title,value,min,max,unit,kind,who,note,spread,setting}=entry
   rows.push([`${title} \`${key}\``,value,span(min,max),unit,kind,who,link(entry),setting?`${note} Spread: ${spread.text}.`:note])
  }
  parts.push(`### ${group}`,source.groups[group],table(['Number','Value','Range','Unit','How sure','Who was measured','Source','Note'],rows))
 }
 return parts.join('\n\n')
}

/** Turns the three tables by region into one list, and joins regions that share a value from the same people.
 * @param {object} source - exports of evidence.js [none]
 * @returns {object[]} [{part, title, places, value, low, high, unit, kind, how, who, page}] [unit named in each entry]
 * @equation none, bookkeeping
 * @source `layerTable`, `layoutTable`, `pressTable` and `references` of evidence.js
 * @limits guide-first, guide-names
 */
function regionCells(source){
 const cells=[],joined=new Map()
 for(const [region,layers] of Object.entries(source.layerTable))for(const [layer,{mm,low,high,kind,how,rows}] of Object.entries(layers)){
  const place=region.replace(/[A-Z]/g,letter=>' '+letter.toLowerCase())
  cells.push({part:'Layers by region',title:layerNames[layer]??layer,place,value:mm,low,high,unit:'mm',kind,how:how.startsWith(kind)?how:`${kind}: ${how}`,rows})
 }
 for(const region of Object.values(source.layoutTable))for(const [key,title,unit] of hairColumns){
  const kind=region.kinds[key],value=[region[key]].flat().join(', ')
  cells.push({part:'Hairs at the surface by region',title,place:region.title,value,low:region[`${key}Low`],high:region[`${key}High`],unit,kind,how:kind,rows:region.rows[key]})
 }
 for(const {title:place,K,low,high,kind,rows} of Object.values(source.pressTable))
  cells.push({part:'Pressing by region',title:'Pressing stiffness K, for a tip 3 mm wide',place,value:K,low,high,unit:'N',kind,how:kind,rows})
 for(const {place,rows,...cell} of cells){
  const row=source.references[rows[0]]
  const whole={...cell,who:row?row.who:'nobody',page:row?link(row):'chosen by the builders'} // not a limit: says that no research row is given
  const key=JSON.stringify(whole)
  if(!joined.has(key))joined.set(key,{...whole,places:[]})
  joined.get(key).places.push(place)
 }
 return Object.values(Object.groupBy(joined.values(),cell=>cell.title)).flat()
}

/** Tables of the numbers that change over the head: layers, hairs and pressing.
 * @param {object} loaded - result of load [none]
 * @returns {string} Markdown [none]
 * @equation none, bookkeeping
 * @source the three region tables of evidence.js
 * @limits guide-first, guide-names
 */
export function regionTables(loaded){
 const source=numbersOf(loaded)
 if(!source)return noNumbers // not a limit: says what is missing
 const parts=['## Numbers that change over the head','Regions with the same value from the same people share a row.']
 for(const [part,cells] of Object.entries(Object.groupBy(regionCells(source),cell=>cell.part))){
  const rows=cells.map(({title,places,value,low,high,unit,how,who,page})=>[title,places.join('; '),value,span(low,high),unit,how,who,page])
  parts.push(`### ${part}`,table(['Quantity','Where on the head','Value','Range','Unit','How sure','Who was measured','Source'],rows))
 }
 return parts.join('\n\n')
}

/** Reads the documentation blocks of a module: name, first sentence and source line.
 * @param {string} text - source of the module [none]
 * @returns {object[]} [{name, does, source}] [none]
 * @equation none, bookkeeping
 * @source plan section 0 rule 6: the form of a block
 * @limits a block has to stand directly before the thing it describes; docs.test.mjs checks that
 */
function blocksOf(text){
 const blocks=[],shape=/\/\*\*((?:(?!\*\/)[^])*)\*\/\s*(?:(?:export|default|async|static|function|class|const|let|get|set)\b\s*)*([\w$#.]+)/g
 for(const [,block,name] of text.matchAll(shape)){
  const [does,...tags]=block.replace(/^\s*\* ?/gm,'').split(/^@/m)
  blocks.push({name,does:does.trim().split(/(?<=\.)\s/)[0],source:tags.filter(tag=>tag.startsWith('source ')).map(tag=>tag.slice(7).trim()).join(' ')})
 }
 return blocks
}

/** List of everything that was assumed: numbers, parts of numbers, regions and laws.
 * @param {object} loaded - result of load [none]
 * @returns {string} Markdown [none]
 * @equation none, bookkeeping
 * @source kind, spread and note in evidence.js; `@source` lines and `limits` of every module
 * @limits guide-words
 */
export function assumptionList(loaded){
 const source=numbersOf(loaded),assumed=/assum/i,parts=['## Every assumption']
 if(source){
  const whole=[],partly=[],places=[]
  for(const [key,entry] of Object.entries(source.evidence)){
   const {title,value,unit,kind,note,spread,who}=entry,name=`${title} \`${key}\``
   if(kind==='assumption')whole.push([name,value,unit,note,who,link(entry)])
   else{
    const said=note.split(/(?<=\.) /).filter(sentence=>assumed.test(sentence))
    if(assumed.test(spread.text))said.unshift(`Spread: ${spread.text}.`)
    if(said.length)partly.push([name,value,kind,said.join(' ')])
   }
  }
  for(const {title,places:where,value,unit,kind,how,who,page} of regionCells(source))
   if(kind==='assumption')places.push([title,where.join('; '),value,unit,how,who,page])
  parts.push('### Numbers nobody measured',table(['Number','Value','Unit','Why this value','Who was measured','Closest source'],whole),
   '### Assumed parts of measured and derived numbers',table(['Number','Value','How sure','The assumed part'],partly),
   '### Assumed values by region',table(['Quantity','Where on the head','Value','Unit','How it was found','Who was measured','Closest source'],places))
 }else parts.push(noNumbers)
 const laws=[],held=[]
 for(const {name,text,exports} of loaded.modules){
  for(const block of blocksOf(text))if(assumed.test(block.source))laws.push([`\`${block.name}\` in ${name}`,block.does,block.source])
  const count=exports.limits?.filter(entry=>entry.evidence==='assumption').length
  if(count)held.push(`${count} in ${name}`)
 }
 parts.push('### Laws and shapes that rest on an assumption',table(['Name','What it is','What its source line says'],laws),
  '### Simplifications',`The list of limits has more entries that rest on an assumption: ${held.join(', ')}.`)
 return parts.join('\n\n')
}

/** List of everything a module caps, cuts off, fills in or simplifies, one table per module.
 * @param {object} loaded - result of load [none]
 * @returns {string} Markdown [none]
 * @equation none, bookkeeping
 * @source `limits` of every module
 * @limits guide-broken, guide-tools
 */
export function limitsList(loaded){
 const parts=[],silent=[]
 let count=0
 for(const {name,exports} of loaded.modules){
  if(!exports.limits?.length){silent.push(name);continue}
  const rows=exports.limits.map(({id,where,what,why,effect,evidence})=>[what,why,effect,where,evidence,`\`${id}\``])
  parts.push(`### ${name}`,table(['What happens','Why','What you notice','Where','How sure','Name in the code'],rows))
  count+=rows.length
 }
 if(silent.length)parts.push(`No list of limits yet: ${silent.join(', ')}.`)
 if(loaded.missing.length)parts.push(`Not written yet: ${loaded.missing.join(', ')}.`)
 if(loaded.broken.length)parts.push(`Did not load: ${loaded.broken.map(({name,error})=>`${name} (${error})`).join(', ')}.`)
 return ['## Everything that is capped, cut off, filled in or simplified',`${count} entries in ${loaded.modules.length-silent.length} modules.`,...parts].join('\n\n')
}

/** Finds research rows that the code names although evidence.js has no citation for them. A reader cannot follow those.
 * @param {object} loaded - result of load [none]
 * @returns {object[]} [{row, names}] row number and the modules that name it [none]
 * @equation none, bookkeeping
 * @source `references` of evidence.js: file number, letter, number. Rows of files 05 and 06 have no letter.
 * @limits reads "03-P16, P21 and P22" as three rows; a number in another form is missed
 */
export function strayRows(loaded){
 const known=numbersOf(loaded)?.references,stray=new Map(),shape=/\b(\d\d)-([A-Z]\d{2,3}|(?<=0[56]-)\d{2,3})\b((?:(?:,| and| to) [A-Z]\d{2,3}\b)*)/g
 for(const {name,text} of loaded.modules)for(const [,file,first,more] of text.matchAll(shape))for(const part of [first,...more.matchAll(/[A-Z]\d+/g)]){
  const row=`${file}-${part}`
  if(known?.[row])continue
  if(!stray.has(row))stray.set(row,new Set())
  stray.get(row).add(name)
 }
 return [...stray].map(([row,names])=>({row,names:[...names]})).sort((a,b)=>a.row<b.row?-1:1)
}

/** Table of every reading behind the numbers: what was measured, what was found, on whom and where to read it.
 * @param {object} loaded - result of load [none]
 * @returns {string} Markdown [none]
 * @equation none, bookkeeping
 * @source `references` of evidence.js
 * @limits none
 */
export function sourceTable(loaded){
 const source=numbersOf(loaded)
 if(!source)return noNumbers // not a limit: says what is missing
 const rows=Object.entries(source.references).map(([row,entry])=>[row,entry.what,entry.found,entry.who,link(entry)])
 const parts=['## Every reading behind the numbers',`${rows.length} rows. The code names them by the number in the first column.`,table(['Row','What was measured','Found','On whom','Source'],rows)]
 const stray=strayRows(loaded).map(({row,names})=>`${row} (${names.join(', ')})`)
 if(stray.length)parts.push(`Named in the code, but without a citation here: ${stray.join('; ')}.`)
 return parts.join('\n\n')
}

const partNames={numbers:parameterTables,regions:regionTables,assumptions:assumptionList,limits:limitsList,sources:sourceTable}

/** The whole guide in one text.
 * @param {object} loaded - result of load [none]
 * @returns {string} Markdown [none]
 * @equation none, bookkeeping
 * @source the five parts above
 * @limits none
 */
export function guide(loaded){
 return ['<!-- Written by node lab/scalp/guide.mjs. Change the modules, not this text. -->',...Object.values(partNames).map(part=>part(loaded))].join('\n\n')
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const wanted=process.argv[2]
 if(wanted&&!partNames[wanted])throw Error(`no part is called ${wanted}, choose one of ${Object.keys(partNames).join(', ')}`)
 console.log((wanted?partNames[wanted]:guide)(await load()))
}
