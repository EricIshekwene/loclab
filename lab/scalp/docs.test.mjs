// Documentation test of lab/scalp. Run: node lab/scalp/docs.test.mjs   (add --list to print every limiting line)
//
// Every function of the scalp has to say what it does, in which units, by which law, from which source and where it
// stops being true, so that a reader can check each step. This file holds the folder to that.
// Part 1 reads JavaScript into a small tree. Part 2 finds every function and every place that caps or replaces a
// value. Part 3 holds the rules. Part 4 proves on samples that the test can fail. Part 5 judges the folder. Part 6
// checks the tables that guide.mjs writes from it.
//
// What a function needs: a JSDoc block with one sentence, @param with a unit for each input, @returns, @equation,
// @source and @limits. What a cap needs: an entry of the module's exported `limits` that names the function in
// `where`, or whose id stands in the @limits tag of the function. An entry for the function around it does not count.
// A line that only looks like a cap needs a comment: // not a limit: <the reason>
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {guide,load,planned,strayRows} from './guide.mjs'

/** What this test decides without being able to know it.
 * @type {object[]} one entry for each rule of thumb [none]
 */
export const limits=[
 {id:'docs-callbacks',where:'survey',what:'A function without a name that fits on one line needs no block.',
  why:'The plan asks for names and longer functions only.',effect:'The summary counts them, but nobody has to explain them.',evidence:'assumption'},
 {id:'docs-words',where:'judge, unitIn',what:'The test sees that a sentence, a unit and a source are there. It cannot tell if they are true.',
  why:'Truth needs a reader who opens the source.',effect:'A wrong unit or a wrong source passes. Reviewers have to catch it.',evidence:'assumption'},
 {id:'docs-null',where:'survey, constant',what:'Returning null or undefined is read as an honest "nothing found", not as a fallback.',
  why:'A caller cannot mistake null for a measured number.',effect:'A function that gives up with null is not listed.',evidence:'assumption'},
 {id:'docs-loops',where:'repeats, circles',what:'A loop to a fixed number counts as an iteration cap when its counter only counts, or when the counter is named like one.',
  why:'Loops over x, y, z also end at a fixed number and hide nothing.',effect:'A capped loop that also uses its counter as an index, under a neutral name, is missed.',evidence:'assumption'},
 {id:'docs-search',where:'holds',what:'if (d < best) best = d is read as a search when best starts from a plain number.',
  why:'It has the same shape as a clamp.',effect:'A clamp on a variable that starts from a plain number is missed in this form. Math.min and Math.max are always seen.',evidence:'assumption'},
 {id:'docs-choice',where:'doubts, weigh',what:'A choice between a computed and a plain value is listed when it asks for size, for a missing value or for zero.',
  why:'Choices by a flag or a case number pick a formula. They hold nothing back.',effect:'A cap that hides behind === or behind a flag is missed.',evidence:'assumption'},
 {id:'docs-early',where:'survey',what:'An early stop is listed when it compares with a number other than 0, 1 and 2.',
  why:'Tests such as n < 2 guard empty lists.',effect:'A cap at 0, 1 or 2 rounds by break or return is missed.',evidence:'assumption'},
 {id:'docs-cover',where:'judge',what:'One entry that names a function covers every limiting line in that function, but not those in named functions inside it.',
  why:'The entry is free text.',effect:'A second cap in the same function can stay unexplained. Run with --list and compare the lines with the entries by eye.',evidence:'assumption'},
 {id:'docs-files',where:'module',what:'Only .js and .mjs files are read. Python files, scripts inside HTML and the other tests are not.',
  why:'Task T9 names the modules.',effect:'A function there can stay without a block.',evidence:'assumption'},
 {id:'docs-shader',where:'shaders',what:'Functions inside shader text are found by their first line. Their caps are not checked.',
  why:'Shader code draws the scalp and does not move it.',effect:'A clamp in a shader is not listed.',evidence:'assumption'}
]

// ---------------------------------------------------------------- part 1: from text to a tree

const shapes={
 space:/\s+/y,
 comment:/\/\/[^\n]*|\/\*[^]*?\*\//y,
 number:/0[xX][\da-fA-F_]+n?|0[bB][01_]+n?|0[oO][0-7_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?n?/y,
 string:/'(?:[^'\\\n]|\\[^])*'|"(?:[^"\\\n]|\\[^])*"/y,
 pattern:/\/(?:[^\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[\w$]*/y,
 word:/#?(?:[\p{ID_Start}$_]|\\u(?:[\da-fA-F]{4}|\{[\da-fA-F]+\}))(?:[\p{ID_Continue}$\u200c\u200d]|\\u(?:[\da-fA-F]{4}|\{[\da-fA-F]+\}))*/uy,
 sign:/>>>=|\.{3}|[=!]==|\*\*=|<<=|>>=|>>>|&&=|\|\|=|\?\?=|=>|[=!<>]=|&&|\|\||\?\?|\?\.(?!\d)|\+\+|--|[-+*/%&|^]=|<<|>>|\*\*|[{}()[\];,<>+\-*/%&|^!~?:=.@`]/y,
 chunk:/(?:[^`\\$]+|\\[^]|\$(?!\{))*/y
}
/** How strongly each two-sided sign binds: a higher number binds first.
 * @type {Map<string,number>} sign to rank [none]
 * @equation none, the order of the grammar
 * @source ECMAScript 2025, 13.6 to 13.13 (binary operators)
 * @limits none
 */
const rank=new Map(Object.entries({'??':1,'||':2,'&&':3,'|':4,'^':5,'&':6,'==':7,'!=':7,'===':7,'!==':7,'<':8,'>':8,'<=':8,'>=':8,
 instanceof:8,in:8,'<<':9,'>>':9,'>>>':9,'+':10,'-':10,'*':11,'/':11,'%':11,'**':12}))

/** Reads the source of one module into a tree of statements and a list of comments.
 * @param {string} source - text of the module [none]
 * @returns {{items:object[], comments:object[]}} nodes with type, start, end, line and last line; comments with their text
 * @equation none, bookkeeping
 * @source ECMAScript 2025 language grammar (ECMA-262, chapters 12 to 16)
 * @limits accepts some programs that JavaScript rejects; reads no JSX and no decorators; stops with an error, never skips
 */
function read(source){
 const comments=[]
 let at=source.startsWith('#!')?source.indexOf('\n'):0 // not a limit: the first character of the text
 let line=1,ready=null,last=null

 /** Ends the reading with the line and the text that did not fit.
  * @param {string} wanted - what the grammar expected here [none]
  * @returns nothing, it always throws
  * @equation none, bookkeeping
  * @source plan section 0 rule 1: nothing may fail in silence
  * @limits none
  */
 function stop(wanted){
  const {line,text}=look()
  throw SyntaxError(`line ${line}: expected ${wanted}, found ${text||'the end of the file'}`) // not a limit: words of the message
 }
 /** Takes the text of one shape at the current place and counts its lines.
  * @param {RegExp} shape - sticky pattern [none]
  * @returns {object|null} text with its place, or null when the shape does not fit here
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 12 (lexical grammar)
  * @limits none
  */
 function match(shape){
  shape.lastIndex=at
  const text=shape.exec(source)?.[0]
  if(!text)return null
  const token={text,start:at,end:at+=text.length,line}
  line+=text.split('\n').length-1
  token.last=line
  return token
 }
 /** Reads the next token. A slash starts a pattern only where a value may stand, and only the caller knows that.
  * @param {boolean} operand - true where a value may stand [none]
  * @returns {object} token with type, text, place, and fresh = first on its line
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 12.1 (which goal symbol applies) and 12.10 (automatic semicolons)
  * @limits none
  */
 function scan(operand){
  let fresh=at===0,gap
  while(gap=match(shapes.space)??match(shapes.comment)){ // not a limit: a gap is white space or a comment
   if(gap.last>gap.line)fresh=true
   if(gap.text[0]==='/')comments.push(gap)
  }
  if(at>=source.length)return {type:'end',text:'',start:at,end:at,line,last:line,fresh:true}
  for(const type of operand?['number','string','pattern','word','sign']:['number','string','word','sign']){
   const token=match(shapes[type])
   if(token)return {...token,type,fresh}
  }
  throw SyntaxError(`line ${line}: cannot read ${source.slice(at,at+12)}`)
 }
 /** Shows the next token without using it up.
  * @param {boolean} [operand] - true where a value may stand [none]
  * @returns {object} the next token
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 12.1: the same slash is read again when a value is expected
  * @limits none
  */
 function look(operand=false){
  if(operand&&ready?.type==='sign'&&ready.text[0]==='/'){
   const {fresh}=ready
   at=ready.start
   ready={...scan(true),fresh}
  }
  return ready??=scan(operand) // not a limit: reads a token when none is waiting
 }
 /** Uses up the next token.
  * @returns {object} that token
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 12
  * @limits none
  */
 function take(){
  if(look().type==='end')stop('more text')
  last=ready
  ready=null
  return last
 }
 /** Shows the token after the next one.
  * @returns {object} that token
  * @equation none, bookkeeping
  * @source ECMAScript 2025: import, async and labels are told apart by the token that follows
  * @limits none
  */
 function ahead(){
  const kept=[at,line,ready,last,comments.length]
  take()
  const token=look()
  ;[at,line,ready,last,comments.length]=kept
  return token
 }
 /** Tells if the next token has this text.
  * @param {string} text - sign or word [none]
  * @returns {boolean} true when it fits
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 12
  * @limits none
  */
 function is(text){return look().text===text}
 /** Uses up the next token if it has this text.
  * @param {string} text - sign or word [none]
  * @returns {boolean} true when it was there
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 12
  * @limits none
  */
 function eat(text){return is(text)&&!!take()}
 /** Uses up a token that must be there.
  * @param {string} text - sign or word [none]
  * @returns {object} that token
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 12
  * @limits none, a missing token ends the reading
  */
 function need(text){return is(text)?take():stop(text)}
 /** Makes a node that reaches from a first token to the last one used.
  * @param {string} type - kind of node [none]
  * @param {object} first - token or node it starts with [none]
  * @param {object} parts - its named parts [none]
  * @returns {object} the node
  * @equation none, bookkeeping
  * @source own tree format
  * @limits none
  */
 function node(type,first,parts){return {type,start:first.start,line:first.line,...parts,end:last.end,last:last.last}}
 /** Ends a statement at a semicolon, a closing brace or a new line.
  * @returns nothing
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 12.10 (automatic semicolon insertion)
  * @limits none
  */
 function finish(){
  if(!eat(';')&&!is('}')&&!look().fresh)stop('a new line or ;')
 }
 /** Reads comma separated values up to a closing bracket. Patterns of inputs have the same form.
  * @param {string} close - the closing bracket [none]
  * @returns {object[]} the values; holes are left out
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 13.2 (arrays, cover grammar of arrow inputs) and 13.3.8 (arguments)
  * @limits none
  */
 function list(close){
  const items=[]
  while(!eat(close)){
   if(eat(','))continue
   const first=look(true)
   items.push(eat('...')?node('spread',first,{value:assignment()}):assignment())
   if(!is(close))need(',')
  }
  return items
 }
 /** Reads the text of a template after its opening backtick, with the values inside it.
  * @param {object} first - the opening backtick [none]
  * @returns {object} template node
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 12.9.6 (template literals)
  * @limits none
  */
 function template(first){
  const items=[]
  for(match(shapes.chunk);source[at]!=='`';match(shapes.chunk)){
   if(!source.startsWith('${',at))stop('the end of a template')
   at+=2
   items.push(expression())
   if(!is('}'))stop('}')
   at=ready.end // the text goes on right behind the brace, so nothing may be read ahead
   ready=null
  }
  at++
  last={end:at,last:line}
  return node('template',first,{items})
 }
 /** Reads the inputs and the body that follow the name of a function.
  * @param {object} first - first token of the function [none]
  * @param {string} kind - function, method, get, set or constructor [none]
  * @param {string} name - its own name, or empty [none]
  * @returns {object} function node
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 15
  * @limits none
  */
 function routine(first,kind,name){
  need('(')
  const inputs=list(')')
  return node('function',first,{kind,name,inputs,body:block()})
 }
 /** Reads an arrow function from its arrow on.
  * @param {object} first - first token of the function [none]
  * @param {object[]} inputs - its inputs [none]
  * @returns {object} function node marked as arrow, because nothing may follow it in an expression
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 15.3 (arrow functions)
  * @limits none
  */
 function arrow(first,inputs){
  need('=>')
  return node('function',first,{arrow:true,kind:'arrow',name:'',inputs,body:is('{')?block():assignment()})
 }
 /** Reads the members of a class or of an object after the opening brace.
  * @param {boolean} inClass - true for a class [none]
  * @returns {object[]} member nodes with key, value, preset and marks such as static or get
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 13.2.5 (objects) and 15.7 (classes)
  * @limits none
  */
 function members(inClass){
  const items=[]
  while(!eat('}')){
   if(eat(',')||eat(';'))continue
   const first=look(),marks=[]
   if(eat('...')){items.push(node('spread',first,{value:assignment()}));continue}
   // Words such as get, set, async and static are marks only when another name follows.
   let token=take()
   while(token.text==='*'||/^(?:static|get|set|async|accessor)$/.test(token.text)&&(!/^(?:sign|end)$/.test(look().type)||is('[')||is('*'))){
    marks.push(token.text)
    token=take()
   }
   if(inClass&&token.text==='static'&&is('{')){items.push(block());continue}
   let key=token.type==='string'?token.text.slice(1,-1):token.text,index=null,value=null,preset=null
   if(token.text==='['){
    index=assignment()
    need(']')
    key=source.slice(token.start,last.end)
   }
   if(is('('))value=routine(first,marks.find(mark=>/^[gs]et$/.test(mark))||(inClass&&key==='constructor'&&!marks.length?key:'method'),key) // not a limit: the kind is a word
   else if(inClass){
    if(eat('='))value=assignment()
    finish()
   }else if(eat(':'))value=assignment()
   else{
    value=node('name',token,{text:key})
    if(eat('='))preset=assignment()
   }
   items.push(node('member',first,{key,index,value,preset,marks}))
  }
  return items
 }
 /** Reads one value: a name, a number, text, a bracket, a function or a class.
  * @returns {object} node of the value
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 13.2 (primary expressions)
  * @limits none
  */
 function primary(){
  const first=look(true),{type,text}=first
  if(type==='end'||type==='sign'&&!/^[`[{(]$/.test(text))stop('a value')
  take()
  if(type==='number'||type==='string'||type==='pattern')return node(type,first,{text})
  if(text==='`')return template(first)
  if(text==='['||text==='{')return node(text==='['?'array':'object',first,{items:text==='['?list(']'):members(false)})
  if(text==='('){
   const items=list(')')
   return is('=>')&&!look().fresh?arrow(first,items):node('group',first,{items})
  }
  const plain=text==='function'||text==='async'&&is('function')&&!look().fresh&&!!take()
  if(plain){
   eat('*')
   return routine(first,'function',is('(')?'':take().text)
  }
  if(text==='new'){
   if(eat('.'))return node('name',take()&&first,{text:'new.target'})
   const start=look(true),target=chain(primary(),start,false)
   return node('call',first,{made:true,target,items:eat('(')?list(')'):[]})
  }
  if(text==='class'){
   const name=is('{')||is('extends')?'':take().text
   const base=eat('extends')?unary():null
   need('{')
   return node('class',first,{name,base,items:members(true)})
  }
  if(text==='async'&&look().type==='word'&&!look().fresh&&ahead().text==='=>'){
   const input=take()
   return arrow(first,[node('name',input,{text:input.text})])
  }
  const name=node('name',first,{text})
  return is('=>')&&!look().fresh?arrow(first,[name]):name
 }
 /** Reads what is attached to a value: .name, [index], (inputs) and templates.
  * @param {object} value - node so far [none]
  * @param {object} first - its first token [none]
  * @param {boolean} [calls] - false behind new, where the first round bracket belongs to new [none]
  * @returns {object} node with everything attached
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 13.3 (left-hand-side expressions)
  * @limits none
  */
 function chain(value,first,calls=true){
  while(!value.arrow){
   const link=look().text
   if(link==='.'||link==='?.'){
    take()
    if(link==='.'||!is('(')&&!is('['))value=node('access',first,{object:value,name:take().text})
   }else if(eat('[')){
    const index=expression()
    need(']')
    value=node('access',first,{object:value,index})
   }else if(calls&&eat('(')){
    const items=list(')')
    if(value.text==='async'&&is('=>')&&!look().fresh)return arrow(first,items)
    value=node('call',first,{target:value,items})
   }else if(is('`'))value=node('call',first,{target:value,items:[template(take())]})
   else break
  }
  return value
 }
 /** Reads a value with the signs before and after it.
  * @returns {object} node
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 13.4 and 13.5 (update and unary expressions)
  * @limits none
  */
 function unary(){
  const first=look(true)
  if(/^(?:[-+!~]|\+\+|--|typeof|void|delete|await)$/.test(first.text)){
   take()
   return node('unary',first,{sign:first.text,value:unary()})
  }
  const value=chain(primary(),first)
  if(value.arrow||look().fresh||!is('++')&&!is('--'))return value
  return node('unary',first,{sign:take().text,value})
 }
 /** Reads values joined by two-sided signs, stronger signs first.
  * @param {number} least - only signs above this rank are used [none]
  * @returns {object} node
  * @equation precedence climbing
  * @source ECMAScript 2025, 13.6 to 13.13 (binary operators)
  * @limits none
  */
 function binary(least){
  const first=look(true)
  let left=unary()
  while(!left.arrow){
   const level=rank.get(look().text)
   if(!(level>least))break
   const sign=take().text
   left=node('binary',first,{sign,left,right:binary(sign==='**'?level-1:level)})
  }
  return left
 }
 /** Reads one full value: a choice, an assignment, a yield or a function.
  * @returns {object} node
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 13.14 and 13.15 (conditional and assignment)
  * @limits none
  */
 function assignment(){
  const first=look(true)
  if(first.type==='word'&&first.text==='yield'){
   take()
   const more=eat('*')||!look(true).fresh&&!/^[)\]},;:]?$/.test(look().text)
   return node('unary',first,{sign:'yield',value:more?assignment():null})
  }
  const left=binary(0)
  if(left.arrow)return left
  if(eat('?')){
   const yes=assignment()
   need(':')
   return node('choice',first,{test:left,yes,no:assignment()})
  }
  if(!/^(?:[-+*/%&|^]|<<|>>>?|\*\*|&&|\|\||\?\?)?=$/.test(look().text))return left
  return node('assign',first,{sign:take().text,target:left,value:assignment()})
 }
 /** Reads values separated by commas.
  * @returns {object} the value, or a series node when there are several
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 13.16 (comma operator)
  * @limits none
  */
 function expression(){
  const first=look(true),items=[assignment()]
  while(eat(','))items.push(assignment())
  return items.length===1?items[0]:node('series',first,{items})
 }
 /** Reads const, let or var with every name in it.
  * @returns {object} node with one item for each name or pattern
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 14.3 (declarations)
  * @limits none
  */
 function variables(){
  const first=take(),items=[]
  do{
   const start=look(true),target=primary()
   items.push(node('variable',start,{target,value:eat('=')?assignment():null}))
  }while(eat(','))
  return node('variables',first,{word:first.text,items})
 }
 /** Reads statements in braces.
  * @returns {object} block node
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 14.2 (blocks)
  * @limits none
  */
 function block(){
  const first=need('{'),items=[]
  while(!eat('}'))items.push(statement())
  return node('block',first,{items})
 }
 /** Reads a value in round brackets, as after if and while.
  * @returns {object} node of the value
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 14
  * @limits none
  */
 function header(){
  need('(')
  const test=expression()
  need(')')
  return test
 }
 /** Reads import and export statements.
  * @param {object} first - the word import or export [none]
  * @returns {object} node; an exported declaration keeps its own type and is marked as exported
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 16.2 (modules)
  * @limits names that only pass through from another file are left out, they are checked there
  */
 function gate(first){
  take()
  if(first.text==='export'){
   if(eat('default')){
    const declared=is('function')||is('class')||is('async')&&ahead().text==='function'
    const value=declared?primary():assignment()
    if(!declared)finish()
    return node('default',first,{value})
   }
   if(!is('{')&&!is('*'))return {...statement(),start:first.start,line:first.line,exported:true}
  }
  const names=[]
  let own=false
  while(!own&&look().type!=='string'){
   if(eat('{'))while(!eat('}'))names.push(take().text)
   else take()
   own=first.text==='export'&&last.text==='}'&&!is('from')
  }
  if(!own)take()
  if(eat('with')){need('{');members(false)}
  finish()
  return node('names',first,{names:own?names:[]}) // not a limit: names from another file are checked there
 }
 /** Reads one statement of any kind.
  * @returns {object} node
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 14
  * @limits none
  */
 function statement(){
  const first=look(true),{type,text}=first
  if(text==='{')return block()
  if(eat(';'))return node('empty',first,{})
  if(type==='word'){
   if(text==='export'||text==='import'&&!/^[(.]$/.test(ahead().text))return gate(first)
   if(text==='function'||text==='class'||text==='async'&&ahead().text==='function')return primary()
   if(text==='const'||text==='let'||text==='var'){
    const value=variables()
    finish()
    return value
   }
   if(text==='if'){
    take()
    const test=header(),yes=statement()
    return node('if',first,{test,yes,no:eat('else')?statement():null})
   }
   if(text==='while'){
    take()
    return node('while',first,{test:header(),body:statement()})
   }
   if(text==='do'){
    take()
    const body=statement()
    need('while')
    const test=header()
    eat(';')
    return node('while',first,{test,body})
   }
   if(text==='for'){
    take()
    eat('await')
    need('(')
    let start=null,test=null,step=null
    if(/^(?:const|let|var)$/.test(look().text))start=variables()
    else if(!is(';')){
     // for (k in list): only a lone name may stand before in, so go back when there is more.
     const kept=[at,line,ready,last,comments.length]
     start=unary()
     if(!is('in')&&!is('of')){
      [at,line,ready,last,comments.length]=kept
      start=expression()
     }
    }
    if(eat('of')||eat('in')){
     const over=expression()
     need(')')
     return node('each',first,{first:start,over,body:statement()})
    }
    need(';')
    if(!is(';'))test=expression()
    need(';')
    if(!is(')'))step=expression()
    need(')')
    return node('for',first,{first:start,test,step,body:statement()})
   }
   if(text==='switch'){
    take()
    const test=header(),items=[]
    need('{')
    while(!eat('}')){
     if(eat('default'))need(':')
     else if(eat('case')){items.push(expression());need(':')}
     else items.push(statement())
    }
    return node('switch',first,{test,items})
   }
   if(text==='try'){
    take()
    const body=block()
    let handler=null
    if(eat('catch')){
     if(eat('('))list(')')
     handler=block()
    }
    return node('try',first,{body,handler,after:eat('finally')?block():null})
   }
   if(/^(?:return|throw|break|continue|debugger)$/.test(text)){
    take()
    const value=look(true).fresh||/^[;}]?$/.test(look().text)?null:expression()
    finish()
    return node(text,first,{value})
   }
   if(ahead().text===':'){
    take()
    take()
    return statement()
   }
  }
  const value=expression()
  finish()
  return node('expression',first,{value})
 }

 const items=[]
 while(look(true).type!=='end')items.push(statement())
 return {items,comments}
}

// ---------------------------------------------------------------- part 2: functions and capped values in the tree

// A counter with such a name counts rounds, whatever else the loop does with it.
const rounds=/^(?:newton|cg|iter|iteration|step|pass|sweep|round|try|attempt|trial|halving|repeat|cycle)s?$/i
// A number stored under such a name says how many rounds, or how far a value may go.
const amounts=/^(?:(?:max|most|maximum|limit)_?(?:newton|cg|iter(?:ation)?s?|steps?|pass(?:es)?|sweeps?|rounds?|tries|attempts?|trials?|halvings?|repeats?|cycles?)|iterations|passes|sweeps|rounds|attempts|tries|halvings|repeats|(?:newton|cg|iteration|step|pass|sweep|round)s?_?(?:max|cap|count))$/i
const caps=/^(?:cap|limit|ceiling)$|^(?:max|min|most|least|cap|limit)(?:imum)?(?:[A-Z_\d]|$)(?<!^(?:max|min|most|least))|(?:Cap|Limit|Ceiling|Max|Min)$/

/** Walks through a node and everything in it, the outer node first.
 * @param {object} node - where to start [none]
 * @param {boolean} [own] - true to stay out of the functions inside it [none]
 * @returns {Iterable<object>} the nodes
 * @equation none, bookkeeping
 * @source own tree format
 * @limits none
 */
function* inside(node,own=false){
 yield node
 for(const part of Object.values(node).flat())if(part?.type&&!(own&&part.type==='function'))yield* inside(part,own)
}

/** Finds the functions written in shader text, with the block above each.
 * @param {string} text - one string or template of the module [none]
 * @param {number} line - line on which the text starts [none]
 * @returns {object[]} records like those of survey
 * @equation none, bookkeeping
 * @source OpenGL ES Shading Language 3.00, 6.1 (function definitions)
 * @limits finds a function by "type name(inputs){"; does not look for caps in it
 */
function shaders(text,line){
 const head=/\b(?:void|bool|u?int|float|[biu]?vec[234]|mat[234](?:x[234])?)\s+(\w+)\s*\(([^(){};]*)\)\s*\{/g
 const records=[]
 for(const found of text.matchAll(head)){
  const before=text.slice(0,found.index),names=[found[1]]
  const inputs=found[2].split(',').map(input=>/(\w+)\s*(?:\[\w*\])?\s*$/.exec(input)?.[1]).filter(name=>name&&name!=='void')
  const block=/\/\*\*(?:(?!\*\/)[^])*\*\/(?=\s*(?:\/\/[^\n]*\s*)*$)/.exec(before)
  records.push({show:`${found[1]} (shader)`,line:line+before.split('\n').length-1,kind:'shader',names,marks:[],
   inputs:inputs.map(name=>({type:'name',text:name})),block:block&&{text:block[0]}})
 }
 return records
}

/** Finds every function, class and constant table of a module, and every line that caps or replaces a value.
 * @param {string} source - text of the module [none]
 * @returns {object} functions, classes, constants, limits, loose (caps outside functions), notes and callbacks (counts)
 * @equation none, bookkeeping
 * @source plan section 0 rules 1 and 6, task T9
 * @limits see the entries docs-callbacks, docs-null, docs-early and docs-loops
 */
function survey(source){
 const {items,comments}=read(source)
 const everything=items.flatMap(item=>[...inside(item)])
 const found={functions:[],classes:[],constants:[],loose:[],limits:null,notes:0,callbacks:0}
 const places=new Map(),noted=new Set(),exported=new Set()

 /** Gives the words of a node without white space, to compare two of them.
  * @param {object} node - any node [none]
  * @returns {string} its text
  * @equation none, bookkeeping
  * @source own tree format
  * @limits none
  */
 function text(node){return source.slice(node.start,node.end).replace(/\s+/g,'')}
 /** Takes away round brackets that hold a single value.
  * @param {object|null} node - any node [none]
  * @returns {object|null} the node inside
  * @equation none, bookkeeping
  * @source own tree format
  * @limits none
  */
 function bare(node){return node?.type==='group'&&node.items.length===1?bare(node.items[0]):node}
 /** Writes down every name that is declared in a node, with the stretch of code where it holds.
  * @param {object} node - any node [none]
  * @param {object} area - node whose names these are: the function, block or loop around it [none]
  * @returns nothing, the names go to `places`
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 9 (scope of names)
  * @limits var counts as block scoped, like let
  */
 function declare(node,area){
  const inner=/^(?:function|block|for|each|switch)$/.test(node.type)?node:area
  const declared=node.type==='function'?node.inputs.map(target=>({target})):node.type==='variables'?node.items:[]
  for(const {target,value} of declared){
   const number=target.type==='name'&&value?constant(value):null
   for(const part of inside(target))if(part.type==='name')places.set(part.text,[...places.get(part.text)??[],{area:inner,number,fixed:node.word==='const'}]) // not a limit: the first of that name
  }
  for(const part of Object.values(node).flat())if(part?.type)declare(part,inner)
 }
 /** Finds the declaration that a name refers to: the one in the smallest stretch of code around it.
  * @param {object} node - any node [none]
  * @returns {object|null} its number (null when computed) and fixed = declared with const, or null when unknown
  * @equation none, bookkeeping
  * @source ECMAScript 2025, chapter 9 (scope of names)
  * @limits none
  */
 function origin(node){
  let best=null
  if(node.type==='name'&&places.has(node.text))for(const place of places.get(node.text))
   if(place.area.start<=node.start&&node.end<=place.area.end&&!(best?.area.start>place.area.start))best=place
  return best
 }
 /** Gives the number a node always has: a number in the text, or a constant with one.
  * @param {object} node - any node [none]
  * @returns {number|null} the number, or null when it is computed [none]
  * @equation none, bookkeeping
  * @source own tree format
  * @limits sums and products of numbers count as computed
  */
 function constant(node){
  const plain=bare(node),{type,text,sign,value,yes,no}=plain
  if(type==='number')return Number(text.replace(/_|n$/g,''))
  if(type==='name'&&text==='Infinity')return Infinity
  if(type==='name'){
   const known=origin(plain)
   return known?.fixed?known.number:null
  }
  if(type==='unary'&&/^[-+]$/.test(sign)&&constant(value)!==null)return Number(sign+1)*constant(value)
  return type==='choice'&&constant(yes)!==null&&constant(no)!==null?constant(yes):null
 }
 /** Tells if a node plainly says "nothing" or yes or no. That is an answer, not a number in disguise.
  * @param {object} node - any node [none]
  * @returns {boolean} true for null, undefined, NaN, true, false and empty text
  * @equation none, bookkeeping
  * @source own rule, see docs-null
  * @limits none
  */
 function quiet(node){return 'text' in bare(node)&&/^(?:null|undefined|NaN|true|false|''|"")$/.test(bare(node).text)}
 /** Tells if a node is a fixed value: a number, text, an empty list or an empty object.
  * @param {object} node - any node [none]
  * @param {boolean} [filled] - true to count lists and objects that hold something [none]
  * @returns {boolean} true for a fixed value
  * @equation none, bookkeeping
  * @source own rule
  * @limits none
  */
 function fixed(node,filled=false){
  const {type,items}=bare(node)
  return constant(node)!==null||type==='string'&&!quiet(node)||(type==='array'||type==='object')&&(filled||!items.length)
 }
 /** Finds the JSDoc block that stands directly before one of these places.
  * @param {...number} places - character positions, tried in order [none]
  * @returns {object|null} the comment, or null
  * @equation none, bookkeeping
  * @source JSDoc: a block belongs to the code that follows it
  * @limits other comments may stand between the block and the code, code may not
  */
 function above(...places){
  for(let end of places)for(const comment of comments.toReversed()){
   if(comment.end>end)continue
   if(source.slice(comment.end,end).trim())break
   if(/^\/\*\*[^/]/.test(comment.text))return comment
   end=comment.start
  }
  return null
 }
 /** Gives a function or class the name of the place it is stored in, and the places where its block may stand.
  * @param {object|null} value - stored value [none]
  * @param {string} name - name of the place [none]
  * @param {...number} places - character positions [none]
  * @returns nothing
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 8.4 (names of anonymous functions)
  * @limits none
  */
 function christen(value,name,...places){
  const target=bare(value)
  if(target?.type==='function'||target?.type==='class')Object.assign(target,{called:name,places})
 }
 /** Writes down a line that caps or replaces a value, unless a comment explains that it is not a limit.
  * @param {object} owner - record the line belongs to [none]
  * @param {string} what - what was seen, in words [none]
  * @param {object} node - where [none]
  * @returns nothing
  * @equation none, bookkeeping
  * @source plan section 0 rule 1
  * @limits none
  */
 function mark(owner,what,node){if(!noted.has(node.line))owner.marks.push({what,line:node.line})}
 /** Tells if an assignment under a condition holds a value back, as in if (x > top) x = top.
  * @param {object} test - the condition [none]
  * @param {object} change - what happens under it [none]
  * @returns {boolean} true when it does
  * @equation x = min(x, top), written as a condition
  * @source own rule, see docs-search
  * @limits a value that starts from a plain number is taken for a search
  */
 function holds(test,change){
  if(change?.type!=='assign'||change.sign!=='=')return false
  const target=text(change.target),all=[...inside(test)]
  if(constant(change.value)!==null)return all.some(part=>text(part)===target)
  const sides=all.filter(part=>part.type==='binary'&&/^[<>]=?$/.test(part.sign)).map(part=>[text(part.left),text(part.right)])
  const search=(origin(change.target)?.number??null)!==null
  return !search&&sides.some(pair=>pair.includes(target)&&pair.includes(text(change.value)))
 }
 /** Tells if the test of a loop compares a counter with a fixed number, or counts it down from one.
  * @param {string} name - the counter [none]
  * @param {object} test - the test of the loop [none]
  * @param {number} begin - number the counter starts from, 0 when unknown [none]
  * @returns {boolean} true when the number of rounds is fixed
  * @equation none, bookkeeping
  * @source own rule, see docs-loops
  * @limits none
  */
 function ends(name,test,begin){
  for(const {type,sign,left,right,value} of inside(test)){
   if(type==='unary'&&sign==='--'&&text(value)===name&&begin>2)return true
   if(type!=='binary'||!/^[<>]=?$/.test(sign))continue
   for(const [side,top] of [[left,right],[right,left]]){
    const number=constant(top)
    if(text(side).replace(/\+\+|--/g,'')===name&&number!==null&&(number!==0||begin>2))return true
   }
  }
  return false
 }
 /** Tells if the body of a loop computes with its counter, as loops over axes and nodes do.
  * @param {string} name - the counter [none]
  * @param {object} body - the body of the loop [none]
  * @returns {boolean} true when the counter is an index, an input of a call or part of a product
  * @equation none, bookkeeping
  * @source own rule, see docs-loops
  * @limits adding a plain number to the counter does not count as computing
  */
 function works(name,body){
  for(const {type,sign,index,items,left,right} of inside(body)){
   const held=type==='access'?[index]:/^(?:call|template|array)$/.test(type)?items:[]
   if(held.some(node=>node&&[...inside(node)].some(part=>part.type==='name'&&part.text===name)))return true
   if(type!=='binary')continue
   const other=bare(left).text===name?right:bare(right).text===name?left:null
   if(other&&(/^(?:[*/%&|^]|\*\*|<<|>>>?)$/.test(sign)||/^[-+]$/.test(sign)&&constant(other)===null))return true
  }
  return false
 }
 /** Tells if a loop runs up to a fixed number of rounds that says nothing about its data.
  * @param {object} loop - for or while node [none]
  * @returns {boolean} true when the counter only counts, or is named like a round
  * @equation none, bookkeeping
  * @source own rule, see docs-loops
  * @limits a counter that also serves as an index is reported only when its name gives it away
  */
 function repeats(loop){
  const {test,step,body}=loop
  if(!test)return false
  for(const {type,sign,target,value} of [test,step,body].filter(Boolean).flatMap(node=>[...inside(node)])){
   const counts=type==='unary'&&/^(?:\+\+|--)$/.test(sign)||type==='assign'&&/^[-+]=$/.test(sign)&&constant(value)===1
   if(!counts)continue
   const counter=type==='unary'?value:target,name=text(counter)
   if(ends(name,test,origin(counter)?.number??0)&&(rounds.test(name)||!works(name,body)))return true // not a limit: 0 means the start is not known
  }
  return false
 }
 /** Tells if a condition asks whether a value is too small, too large or missing. A flag or a case number asks nothing of the kind.
  * @param {object} test - the condition [none]
  * @param {object} other - the value that is used when all is well [none]
  * @returns {boolean} true for a comparison by size, a check for missing values, or a value that is used only when it is not zero
  * @equation none, bookkeeping
  * @source own rule, see docs-choice
  * @limits a choice by === or by an unrelated flag is taken for a case, not for a cap
  */
 function doubts(test,other){
  for(const part of inside(test)){
   if(part.type==='binary'&&/^[<>]=?$/.test(part.sign))return true
   const word=part.type==='access'?part.name:part.text
   if(word&&/^(?:undefined|null|NaN|isNaN|isFinite|isInteger)$/.test(word))return true
  }
  const asked=bare(test.type==='unary'&&test.sign==='!'?test.value:test)
  return /^(?:name|access)$/.test(asked.type)&&[...inside(other)].some(part=>text(part)===text(asked))
 }
 /** Checks one node for every way to cap or replace a value.
  * @param {object} node - any node [none]
  * @param {object} owner - record of the function it stands in [none]
  * @returns nothing, findings go to the record
  * @equation none, bookkeeping
  * @source plan section 0 rule 1 and task T9: Math.min, Math.max, clamp, fixed iteration counts and fallbacks
  * @limits see the entries of this test: docs-null, docs-early, docs-loops, docs-search and docs-choice
  */
 function weigh(node,owner){
  const {type,sign,left,right,target,value}=node
  if(type==='access'&&/^(?:min|max)$/.test(node.name)&&node.object.text==='Math')mark(owner,`Math.${node.name}`,node)
  if(type==='call'){
   const called=target.type==='access'?target.name:target.text
   if(/clamp|saturate/i.test(called)&&!node.made||/^(?:min|max)$/.test(called)&&target.object?.text!=='Math')mark(owner,called,node)
  }
  if(type==='choice'){
   const [yes,no]=[bare(node.yes),bare(node.no)],plain=constant(yes)!==null,other=plain?no:yes
   const results=[text(yes),text(no)].sort().join(),compares=[...inside(node.test)].filter(part=>part.type==='binary'&&/^[<>]=?$/.test(part.sign))
   const compared=compares.some(part=>[text(part.left),text(part.right)].sort().join()===results)
   const replaced=plain!==(constant(no)!==null)&&!quiet(other)&&other.type!=='string'&&doubts(node.test,other)
   if(compared||replaced)mark(owner,'a choice with a fixed value',node)
  }
  if(type==='binary'){
   if(sign==='&&'&&holds(left,bare(right)))mark(owner,'a value held by a condition',node)
   if(sign==='??'?!quiet(right):sign==='||'&&fixed(right,true))mark(owner,`a fallback after ${sign}`,node)
  }
  if(type==='assign'&&/^(?:\?\?|\|\|)=$/.test(sign)&&fixed(value))mark(owner,`a fallback after ${sign}`,node)
  if(type==='if'){
   const branch=node.yes.type==='block'?node.yes.items:[node.yes],end=branch.at(-1)
   for(const item of branch)if(item.type==='expression'&&holds(node.test,bare(item.value)))mark(owner,'a value held by a condition',item)
   const stops=/^(?:break|continue)$/.test(end?.type)||end?.type==='return'&&(!end.value||quiet(end.value))
   const sides=[...inside(node.test)].filter(part=>part.type==='binary'&&/^[<>]=?$/.test(part.sign)).flatMap(part=>[part.left,part.right])
   if(stops&&sides.some(side=>![null,0,1,2].includes(constant(side))))mark(owner,'an early stop at a fixed number',node)
  }
  if((type==='for'||type==='while')&&repeats(node))mark(owner,'a fixed number of rounds',node)
  if(type==='try'&&node.handler&&![...inside(node.handler)].some(part=>part.type==='throw'))mark(owner,'an error that is caught and not passed on',node)
  if(type==='variables')for(const item of node.items){
   for(const part of inside(item.target))if(part.type==='assign'||part.preset)mark(owner,'a default inside the function',part)
   if(node.word==='const'&&item.value)title(text(item.target),item.value,owner,item)
  }
  if(type==='assign'&&sign==='=')title(text(target).split('.').at(-1),value,owner,node)
  if(type==='member'&&(node.preset||value))title(node.key,node.preset??value,owner,node) // not a limit: a member has one or the other
 }
 /** Checks if a plain number is stored under a name that says cap or rounds, such as maxRounds = 40 or cap = 0.6.
  * @param {string} name - name of the place [none]
  * @param {object} value - what is stored [none]
  * @param {object} owner - record of the function it stands in [none]
  * @param {object} node - where [none]
  * @returns nothing, findings go to the record
  * @equation none, bookkeeping
  * @source plan section 0 rule 1
  * @limits plain min and max are the ends of a range in a table and are left out; so is a start at 0
  */
 function title(name,value,owner,node){
  const number=constant(value)
  if(number===null||number===0)return
  if(amounts.test(name)&&number>2)mark(owner,'a fixed number of rounds',node)
  else if(caps.test(name))mark(owner,'a number named as a cap',node)
 }
 /** Looks at one node, writes down what it is, and goes on with its parts.
  * @param {object} node - any node [none]
  * @param {object} frame - where it stands: owner, path, names, stem, stage, table and input [none]
  * @returns nothing, findings go to the result of survey
  * @equation none, bookkeeping
  * @source plan section 0 rule 6
  * @limits a function without a name that fits on one line is only counted, see docs-callbacks
  */
 function visit(node,frame){
  const {type}=node,next={...frame}
  if(/^(?:expression|variables|return|throw|if|while|for|each|switch|try|default)$/.test(type)){
   next.stage=node.start
   next.table=type==='variables'&&!frame.names.length
  }
  if(type==='variables')node.items.forEach((item,k)=>christen(item.value,text(item.target),item.start,...k?[]:[node.start]))
  if(type==='assign'&&!frame.input)christen(node.value,text(node.target),node.start)
  if(type==='member')christen(node.value,node.key,node.start)
  if(type==='default')christen(node.value,'default',node.start)
  if(/^(?:variable|member)$/.test(type)&&bare(node.value)?.type==='object')next.path+=`${node.key??text(node.target)}.`
  if(type==='class'){
   const show=frame.path+(node.called||node.name||'(class without a name)')
   found.classes.push({show,line:node.line,block:above(node.start,...node.places??[])})
   next.path=`${show}.`
  }
  if(type==='function'){
   const name=node.called||node.name
   if(name||node.line!==node.last){
    // An entry of limits has to name the function itself. One without a name counts as part of the function it stands in.
    const names=name?[name.replace(/[^\w$#.]/g,'').split('.').at(-1)]:frame.names.length?frame.names:frame.stem
    next.owner={show:frame.path+(name||'(function without a name)'),line:node.line,kind:node.kind,inputs:node.inputs,body:node.body,
     names,marks:[],block:above(node.start,...node.places??[],...name?[]:[frame.stage]),table:!name&&frame.table}
    next.names=names
    next.path=`${next.owner.show} > `
    found.functions.push(next.owner)
   }else found.callbacks++
   const answers=node.body.type==='block'?[...inside(node.body,true)].filter(part=>part.type==='return'&&part.value):[]
   if(answers.some(answer=>!fixed(answer.value)&&!quiet(answer.value)))
    for(const answer of answers)if(fixed(answer.value))mark(next.owner,'a fixed answer',answer)
   for(const input of node.inputs)visit(input,{...next,input:true})
   visit(node.body,{...next,input:false})
   return
  }
  weigh(node,frame.owner)
  for(const part of Object.values(node).flat())if(part?.type)visit(part,next)
 }
 /** Gives the content of a text value, also when it is put together with plus signs.
  * @param {object|null} node - value of a limits entry [none]
  * @returns {string} the text, or the source of a value that is not text
  * @equation none, bookkeeping
  * @source plan section 0 rule 1
  * @limits none
  */
 function words(node){
  const value=bare(node)
  if(!value)return ''
  if(value.type==='binary'&&value.sign==='+')return words(value.left)+words(value.right)
  return value.type==='string'||value.type==='template'?source.slice(value.start+1,value.end-1).replace(/\\(.)/g,'$1'):source.slice(value.start,value.end)
 }

 for(const comment of comments)if(/not a limit:\s*\S/.test(comment.text)){
  const alone=!source.slice(source.lastIndexOf('\n',comment.start)+1,comment.start).trim()
  noted.add(alone?comment.last+1:comment.line)
  found.notes++
 }
 for(const node of everything)if(node.type==='names')for(const name of node.names)exported.add(name)
 for(const item of items)declare(item,{start:0,end:source.length})
 for(const item of items){
  const stem=item.type==='variables'?item.items.map(part=>text(part.target)):['module']
  const owner={show:stem[0],line:item.line,names:stem,marks:[],block:above(item.start)}
  visit(item,{owner,path:'',names:[],stem,stage:item.start,table:false,input:false})
  if(owner.marks.length)found.loose.push(owner)
  const values=item.type==='variables'?item.items:item.type==='default'?[{target:null,value:item.value,start:item.start,line:item.line}]:[]
  for(const [k,{target,value,start,line}] of values.entries()){
   const holder=bare(value),name=target?text(target):'default'
   if(!holder||holder.type==='function'||holder.type==='class')continue
   const shown=!target||item.exported||exported.has(name),block=above(start,...k?[]:[item.start])
   if(name==='limits'&&shown){
    const list=(holder.type==='array'?holder.items:[holder]).filter(entry=>entry.type!=='spread')
    const entries=list.map(entry=>Object.fromEntries((entry.items??[]).filter(part=>part.type==='member').map(part=>[part.key,words(part.value)])))
    found.limits={line,block,entries,lines:list.map(entry=>entry.line)}
    continue
   }
   // A table is a list or an object with at least two numbers other than zero.
   const inner=[...inside(holder,true)]
   const table=inner.some(part=>part.type==='array'||part.type==='object')&&inner.filter(part=>part.type==='number'&&constant(part)).length>1
   if(shown||table)found.constants.push({show:name,line,block,kind:'constant',marks:[]})
  }
 }
 for(const node of everything)if(node.type==='template'||node.type==='string')found.functions.push(...shaders(source.slice(node.start,node.end),node.line))
 return found
}

// ---------------------------------------------------------------- part 3: the rules

// Section 0 rule 4 of the plan names the main units. An unknown one fails until it is added here.
const units=new Set(('mm cm m um µm μm nm N mN uN kN Nmm gf g mg ug µg μg kg s ms min h day days week weeks year years rad deg degrees '+
 'Pa kPa MPa GPa J mJ uJ Hz px % none dimensionless unitless count index indices ratio share fraction factor percent hairs nodes').split(' '))

/** Tells if a text holds a unit in square brackets, such as [mm], [N/mm2] or [none].
 * @param {string} text - description of an input or a result [none]
 * @returns {boolean} true when it does
 * @equation none, bookkeeping
 * @source plan section 0 rules 4 and 6
 * @limits knows only the units in the list above and phrases such as [unit of the entry]; row numbers such as [05-54] are not units
 */
function unitIn(text){
 for(const [,inner] of text.matchAll(/(?<![\w\])])\[([^[\]]+)\]/g)){
  if(/\b(?:\d\d|FIB)-[A-Z]?\d|\b[A-Z]\d{2,}/.test(inner))continue
  if(/^\s*(?:-|1|0(?:\.0)?\s*(?:-|to|\.\.)\s*1(?:\.0)?)\s*$|\bL\*|^\s*(?:same )?units? (?:of|named|in|inside|as)\b|^\s*as (?:named|given|in)\b/.test(inner)||inner.split(/[^A-Za-zµμ%]+/).some(word=>units.has(word)))return true
 }
 return false
}

/** Splits a JSDoc block into its sentence and its tags.
 * @param {string} text - the whole comment [none]
 * @returns {{sentence:string, tags:object[]}} words before the first tag, and each tag with name and text
 * @equation none, bookkeeping
 * @source JSDoc block tags: a tag starts a line and runs to the next tag
 * @limits none
 */
function explain(text){
 const block={sentence:'',tags:[]}
 for(const row of text.replace(/^\/\*\*|\*\/$/g,'').split('\n').map(row=>row.replace(/^\s*\*?\s?/,''))){
  const tag=/^\s*@(\w+)\s*(.*)$/.exec(row)
  if(tag)block.tags.push({name:tag[1],text:tag[2]})
  else if(block.tags.length)block.tags.at(-1).text+=` ${row}`
  else block.sentence+=` ${row}`
 }
 return block
}

/** Splits the text of a @param or @returns tag into type, name and words.
 * @param {string} text - text behind the tag [none]
 * @param {boolean} named - true for @param, false for @returns, which has no name [none]
 * @returns {{type:string, name:string, words:string}} the parts, empty where nothing was written
 * @equation none, bookkeeping
 * @source JSDoc @param: {type} name - words, or [name=default] for an input that may be left out
 * @limits none
 */
function pieces(text,named){
 const parts=[]
 let rest=text.trim()
 for(const [open,close] of named?['{}','[]']:['{}']){
  let depth=0,k=0
  if(rest[0]===open)do depth+=(rest[k]===open)-(rest[k]===close);while(++k<rest.length&&depth)
  parts.push(k?rest.slice(1,k-1):'')
  rest=rest.slice(k).trim()
 }
 let [type,name]=parts
 if(named&&!name)[,name,rest]=/^(\S*)\s*([^]*)$/.exec(rest)
 return {type,name:named?name.replace(/\s*=[^]*$/,'').replaceAll('[]',''):'',words:rest}
}

/** Lists the names of the fields a function takes from an input: those in its braces, or those it reads from "options".
 * @param {object} input - input node [none]
 * @param {object} body - body of the function [none]
 * @returns {{name:string|null, fields:string[], open:boolean}} name of a plain input, its fields, and open = more may follow
 * @equation none, bookkeeping
 * @source task T9: a destructured options input needs its fields documented
 * @limits an object under another name than options, such as settings, is described as a whole
 */
function fieldsOf(input,body){
 const fields=new Set()
 let open=false,base=input
 while(base.type==='assign'||base.type==='spread')base=base.type==='assign'?base.target:base.value
 /** Adds the fields of a pattern in braces, also those of patterns inside it.
  * @param {object} pattern - object node with its members [none]
  * @param {string} path - names that lead to it, each with a dot [none]
  * @returns nothing
  * @equation none, bookkeeping
  * @source ECMAScript 2025, 14.3.3 (destructuring)
  * @limits fields with a computed name are taken as they are written
  */
 function gather(pattern,path){
  for(const {type,key,value} of pattern.items){
   if(type==='spread'){open=true;continue}
   const held=value.type==='assign'?value.target:value
   if(held.type==='object')gather(held,`${path}${key}.`)
   else fields.add(path+key)
  }
 }
 if(base.type==='object')gather(base,'')
 else open=true
 if(base.text==='options'&&body)for(const {type,object,name,target,value} of inside(body)){
  if(type==='access'&&name&&object.text==='options')fields.add(name)
  if(type==='variable'&&value?.text==='options'&&target.type==='object')gather(target,'')
 }
 return {name:base.type==='name'?base.text:null,fields:[...fields],open}
}

/** Finds the entries of limits that speak about a function.
 * @param {object} record - one record of survey [none]
 * @param {object[]|null} entries - limits of the module, or null when it exports none [none]
 * @returns {string[]} ids of the entries that name the function in `where`, that its @limits tag names by id, or that hold for the function it is said to be like ("as newLife")
 * @equation none, bookkeeping
 * @source plan section 0 rule 1
 * @limits an entry covers the whole function without the named functions inside it, see docs-cover
 */
function covers(record,entries){
 const told=explain(record.block?.text??'').tags.filter(({name})=>name==='limits').map(({text})=>text).join(' '),ids=[]
 const words=told.split(/[^\w-]+/),names=[...record.names,...[...told.matchAll(/\bas `?(?:[\w$#]+\.)*([\w$#]+)/g)].map(found=>found[1])]
 for(const {id,where} of entries??[]){ // not a limit: no entries, no ids
  const parts=where?.split(/[^\w$#]+/)
  if(names.some(name=>parts?.includes(name))||id&&words.includes(id))ids.push(id)
 }
 return ids
}

/** Holds one function, constant or class against the rules.
 * @param {object} record - one record of survey [none]
 * @param {object[]|null} entries - limits of the module, or null when it exports none [none]
 * @returns {string[]} what is missing, in words; empty when all is there
 * @equation none, bookkeeping
 * @source plan section 0 rules 1 and 6, task T9
 * @limits see the entries docs-words and docs-cover
 */
function judge(record,entries){
 const {kind,block,inputs,body,marks,table}=record,gaps=[],{sentence,tags}=explain(block?.text??'')
 if(marks.length&&!covers(record,entries).length){
  const seen=[...new Set(marks.map(({what,line})=>`${what} (line ${line})`))].join(', ')
  gaps.push(entries?`${seen}, but no entry of limits names it in "where"`:`${seen}, but the module exports no limits`)
 }
 if(kind==='module')return gaps
 if(!block)return ['no JSDoc block',...gaps]
 if(table)return gaps // it helps to fill a constant, and the block of that constant is held against the rules by itself
 /** Gives the text of a tag.
  * @param {...string} names - names it may have [none]
  * @returns {string} its text, empty when it is missing
  * @equation none, bookkeeping
  * @source JSDoc
  * @limits none
  */
 const tag=(...names)=>tags.find(({name})=>names.includes(name))?.text.trim()??''
 if((sentence.match(/[A-Za-z]+/g)??[]).length<3)gaps.push('no sentence')
 if(block.text.includes('\u2014'))gaps.push('an em-dash')
 if(kind==='class')return gaps
 const constant=kind==='constant',result=constant?tag('returns','return','type'):tag('returns','return')
 if(!result)gaps.push(constant?'no @returns or @type':'no @returns')
 for(const name of ['equation','source','limits'])if(!tag(name))gaps.push(`no @${name}`)
 if(tag('equation')&&!/^none\b/i.test(tag('equation'))&&/^none\W*$/i.test(tag('source')))gaps.push('an equation, but @source says only none (say why, or write assumption)')
 if(marks.length&&/^none\b/i.test(tag('limits')))gaps.push(`@limits says none, but see line ${marks[0].line}`)
 if(constant)return unitIn(block.text)?gaps:[...gaps,'no unit']
 const {type,words}=pieces(result,false)
 if(result&&!unitIn(words)&&(/\bnumber\b|\bbigint\b|\d+(?:Clamped)?Array\b/.test(type)||!type&&!/^(?:nothing|none|void|undefined)\b/i.test(words)))gaps.push('no unit in @returns')

 const given=tags.filter(({name})=>name==='param').map(({text})=>pieces(text,true))
 const wanted=inputs.map(input=>fieldsOf(input,body))
 // An input in braces has no name of its own, so it takes the first documented name that is left.
 const spare=given.filter(({name})=>!name.includes('.')&&!wanted.some(input=>input.name===name))
 for(const {name,fields,open} of wanted){
  const own=name?given.find(item=>item.name===name):spare.shift()
  if(!own){gaps.push(name?`no @param ${name}`:`no @param for the input in brackets${fields.length?`: ${fields.join(', ')}`:''}`);continue}
  const under=given.filter(item=>item.name.startsWith(`${own.name}.`)),inner=under.map(item=>item.name.slice(own.name.length+1))
  for(const field of fields)if(!inner.includes(field))gaps.push(`no @param ${own.name}.${field}`)
  if(!open)for(const field of inner)if(!fields.some(real=>real===field||real.startsWith(`${field}.`)||field.startsWith(`${real}.`)))gaps.push(`@param ${own.name}.${field} is not an input`)
  for(const item of [own,...under]){
   // An object whose fields are listed below it has no unit of its own.
   const leads=under.some(({name})=>name.startsWith(`${item.name}.`))
   if(!leads&&!unitIn(item.words))gaps.push(`no unit for ${item.name}`)
  }
  for(const item of [own,...under])if(!/[A-Za-z]/.test(item.words.replace(/\[[^\]]*\]\W*$/,'')))gaps.push(`no words for ${item.name}`)
 }
 for(const {name} of spare)if(inputs.length||name!=='none')gaps.push(`@param ${name} is not an input`)
 return gaps
}

/** Checks one module.
 * @param {string} source - text of the module [none]
 * @param {object[]|null} [borrowed] - entries of limits that it takes over from another module, see `takenOver` [none]
 * @returns {object} result of survey with problems: line, name and what is missing; and entries: those of its own limits, else the borrowed ones
 * @equation none, bookkeeping
 * @source plan section 0 rules 1, 3 and 6, task T9
 * @limits none
 */
function inspect(source,borrowed=null){
 const found=survey(source),entries=found.limits?.entries??borrowed,problems=[] // not a limit: a module without a list of its own is held against the one it passes on
 for(const record of [...found.functions,...found.constants,...found.classes.map(item=>({...item,kind:'class',marks:[]})),...found.loose.map(item=>({...item,kind:'module'}))]){
  const gaps=judge(record,entries)
  if(gaps.length)problems.push({line:record.line,show:record.show,gaps})
 }
 if(found.limits){
  const {line,block,lines}=found.limits,gaps=judge({kind:'class',block,marks:[]},entries)
  if(gaps.length)problems.push({line,show:'limits',gaps})
  for(const [k,entry] of entries.entries()){
   const gaps=['id','where','what','why','effect','evidence'].filter(key=>!entry[key]?.trim()).map(key=>`no ${key}`)
   if(entry.evidence&&!/\b(?:measured|derived|assumption)\b/.test(entry.evidence))gaps.push('evidence is not measured, derived or assumption')
   if(gaps.length)problems.push({line:lines[k],show:`limits entry ${entry.id??''}`.trim(),gaps})
  }
 }
 problems.sort((a,b)=>a.line-b.line)
 return {...found,problems,entries}
}

// ---------------------------------------------------------------- part 4: proof that the test can fail

// Every form of function, with traps: code inside comments, text and patterns that must not count as functions.
const sample=`// function fakeOne(){}
/** Every rounding of this sample. */
export const limits=[
 {id:'sample-gap',where:'spacing',what:'A gap is never below the width of a hair.',why:'Hairs do not overlap.',effect:'Crowded groups grow wider.',evidence:'assumption'},
 {id:'sample-press',where:'Sheet.press',what:'Depth is never below 0.',why:'A tip cannot pull.',effect:'No lift.',evidence:'derived'}
]
/** Thickness of two layers.
 * @type {object} layer to thickness [mm]
 * @equation none, copied
 * @source 01-layers L045, measured on adults
 * @limits crown only
 */
export const layers={skin:1.5,fat:2.5}
/** Distance between the hairs of one group.
 * @param {object} options - the group
 * @param {number} options.count - hairs in the group [count]
 * @param {number} [options.width=0.3] - width of the group [mm]
 * @param {number} options.hair.wide - long axis of one hair [mm]
 * @param {...number} extra - gaps to add [mm]
 * @returns {number} distance [mm]
 * @equation s = width / (count - 1) + sum(extra)
 * @source 04-layout H3, measured
 * @limits sample-gap
 */
export function spacing({count,width=.3,hair:{wide}},...extra){
 const text='function fakeTwo(){',rule=/[/"'\`{]function fakeThree\\(/g,half=(width+wide)/2/1
 /** Adds one gap to a sum.
  * @param {number} total - sum so far [mm]
  * @param {number} [gap] - next gap [mm]
  * @returns {number} new sum [mm]
  * @equation total + gap
  * @source arithmetic
  * @limits none
  */
 const add=(total,gap=0)=>total+gap
 const label=\`\${[1,2].map(k=>\`\${k}}\`)} function fakeFour(){\`
 return Math.max(wide,width/(count-1)+extra.reduce(add,0)+0*(half+label.length+text.search(rule)))
}
/** Splits a place into named parts.
 * @param {number[]} point - x, y and z [mm]
 * @returns {object} the same numbers by name
 * @equation none, bookkeeping
 * @source none, bookkeeping
 * @limits none
 */
export const place=([x,y,z])=>({x,y,z})
/** Skin that can be pressed. */
export class Sheet extends Array{
 static #made=0
 static{Sheet.#made=1}
 /** Tells how deep a force goes.
  * @param {number} forceN - push [N]
  * @returns {number} depth [mm]
  * @equation depth = F / k
  * @source assumption
  * @limits none
  */
 depth=forceN=>forceN/this.stiffness
 /** Makes a sheet.
  * @param {number} [stiffness] - force per depth [N/mm]
  * @returns {Sheet} the sheet
  * @equation none, bookkeeping
  * @source 02-S01, measured
  * @limits none
  */
 constructor(stiffness=.0086){super();this.stiffness=stiffness}
 /** Counts the sheets.
  * @returns {number} sheets made so far [count]
  * @equation none, bookkeeping
  * @source none, bookkeeping
  * @limits none
  */
 static get made(){return Sheet.#made}
 /** Changes the stiffness.
  * @param {number} value - depth per force [mm/N]
  * @returns nothing
  * @equation stiffness = 1 / value
  * @source algebra
  * @limits none
  */
 set softness(value){this.stiffness=1/value}
 /** Gives the force at a depth.
  * @param {number} depth - how far the skin is pressed [mm]
  * @returns {number} force [N]
  * @equation F = k depth
  * @source 02-S01, measured
  * @limits none
  */
 #law(depth){return this.stiffness*depth}
 /** Presses the sheet.
  * @param {number} depth - how far the skin is pressed [mm]
  * @returns {number} force [N]
  * @equation F = k max(0, depth)
  * @source 02-S01, measured
  * @limits sample-press
  */
 press(depth){return this.#law(depth<0?0:depth)}
 /** Presses in small steps.
  * @param {number} count - number of steps [count]
  * @returns {AsyncGenerator<number>} force after each step [N]
  * @equation F = k n
  * @source 02-S01, measured
  * @limits none
  */
 static async *#steps(count){for(let k=0;k<count;k++)yield* [k]}
 /** Lists the forces kept in the sheet.
  * @returns {Iterable<number>} forces [N]
  * @equation none, bookkeeping
  * @source none, bookkeeping
  * @limits none
  */
 *[Symbol.iterator](){for(const a of [1])if(a)/x/g.test(a);yield 1}
}
/** Laws by name.
 * @type {object} name to law, each takes a stretch and gives a force [N]
 * @equation see each law
 * @source see each law
 * @limits none
 */
export const laws={
 /** Force of a plain spring.
  * @param {number} stretch - how far it is pulled [mm]
  * @returns {number} force [N]
  * @equation F = 2 stretch
  * @source assumption
  * @limits none
  */
 spring(stretch){return 2*stretch},
 /** Force of something that holds nothing.
  * @returns {number} force [N]
  * @equation F = 0
  * @source assumption
  * @limits none
  */
 'no force':()=>0,
 /** Counts the laws.
  * @returns {number} how many there are [count]
  * @equation none, bookkeeping
  * @source none, bookkeeping
  * @limits none
  */
 get size(){return 2}
}
/** Shader text for the colour.
 * @type {string} GLSL [none]
 * @equation see the function
 * @source see the function
 * @limits look only
 */
export const shader=/* glsl */\`
/** Fades a colour.
 * @param {vec3} colour - base colour [none]
 * @param {float} share - strength, 0 to 1 [none]
 * @returns {vec3} the faded colour
 * @equation colour * share
 * @source assumption
 * @limits look only
 */
vec3 fade(vec3 colour,float share){return colour*share;}
\`
/** Adds up a list, one place after another.
 * @param {number} value - next number [mm]
 * @param {number} k - its place in the list [index]
 * @returns nothing
 * @equation none, bookkeeping
 * @source none, bookkeeping
 * @limits none
 */
layers.list?.forEach((value,k)=>{
 layers.sum+=k*value
})
`
const forms=['spacing','spacing > add','place','Sheet.depth','Sheet.constructor','Sheet.made','Sheet.softness','Sheet.#law','Sheet.press','Sheet.#steps',
 'Sheet.[Symbol.iterator]','laws.spring','laws.no force','laws.size','(function without a name)','fade (shader)']

const whole=inspect(sample)
assert.deepEqual(whole.problems,[],'the documented sample has to pass')
assert.deepEqual(whole.functions.map(({show})=>show),forms,'every form of function is found, and nothing inside text, patterns or comments')
assert.equal(whole.callbacks,1,'one short callback is counted')

// Take every line out of every block, then every unit, then every whole block. Each time the test has to notice.
let planted=0
const rows=sample.split('\n')
for(const [k,row] of rows.entries()){
 const cuts=[]
 if(/^\s*\* @/.test(row))cuts.push([...rows.slice(0,k),...rows.slice(k+1)])
 if(/^\s*\/\*\* /.test(row)){
  const end=rows.findIndex((line,j)=>j>=k&&line.includes('*/'))
  cuts.push(rows.with(k,row.replace(/\/\*\* [^*]*/,'/** ')),[...rows.slice(0,k),...rows.slice(end+1)])
 }
 if(/@param|@type|\{number\}/.test(row)&&/ \[[^\]]+\]$/.test(row))cuts.push(rows.with(k,row.replace(/ \[[^\]]+\]$/,'')),rows.with(k,row.replace(/\[[^\]]+\]$/,'[05-54]')))
 for(const cut of cuts){
  const {problems}=inspect(cut.join('\n'))
  assert.equal(problems.length,1,`line ${k+1} of the sample is gone or bare, and the test has to say so: ${row}`)
  planted++
 }
}

/** Writes a small module around the body of one function.
 * @param {string} body - code of the function held(x, list) [none]
 * @param {string} [where] - what its only entry of limits names, or empty for no limits [none]
 * @param {string} [told] - text of its @limits tag [none]
 * @returns {string} the module
 * @equation none, bookkeeping
 * @source own sample
 * @limits none
 */
function around(body,where='',told='see limits'){
 const entry=where&&`/** What is held back here. */\nexport const limits=[{id:'held-back',where:'${where}',what:'a',why:'b',effect:'c',evidence:'assumption'}]\n`
 return `${entry}/** Holds a value back.\n * @param {number} x - value [mm]\n * @param {number[]} list - values [mm]\n * @returns {number} value [mm]\n * @equation see code\n * @source assumption\n * @limits ${told}\n */
export function held(x,list){\n ${body}\n}`
}
const held=['return Math.min(x,5)','return Math.max(...list,x)','const {min}=Math\n return min(x,5)','return clamp(x,0,1)','return x>5?5:x','return x<0?0:2*x','return x<list[0]?list[0]:x',
 'if(x>5)x=5\n return x','if(x>list[0]){x=list[0]}\n return x','x>5&&(x=5)\n return x','return list.length?x/list.length:0','return x===undefined?1:x','return x??1','return list||[]','x??=1\n return x',
 'const {size=3}=list\n return x*size','if(!list)return 0\n return list.length*x','for(let k=0;k<40;k++)x-=x*x/2\n return x','for(let k=40;k--;)x/=2\n return x',
 'let k=0\n while(x>1e-9&&k++<50)x/=2\n return x','let k=0\n do{x/=2;k+=1}while(k<50)\n return x','for(;;){if(++x>500)break}\n return x','for(let pass=0;pass<8;pass++)list[pass%2]=x\n return x',
 'const maxRounds=25\n return go(x,maxRounds)','const sweeps=25\n return go(x,sweeps)','const cap=.6\n return go(x,cap)','try{return go(x)}catch{return x}']
for(const body of held){
 const bare=inspect(around(body)).problems,other=inspect(around(body,'another')).problems
 assert.equal(bare.length,1,`a hidden cap has to be seen: ${body}`)
 assert.match(bare[0].gaps.join(),/exports no limits/)
 assert.equal(bare[0].show,'held')
 assert.match(other[0]?.gaps.join()??'nothing',/no entry of limits names it/,body)
 assert.deepEqual(inspect(around(body,'the end of held()')).problems,[],`an entry that names the function settles it: ${body}`)
 assert.match(inspect(around(body,'held','none')).problems[0]?.gaps.join()??'nothing',/@limits says none/)
 planted+=3
}
assert.deepEqual(inspect(around('return Math.max(x,list[0]) // not a limit: the larger of two','','none')).problems,[],'a comment with a reason settles one line')
assert.equal(inspect(around('return Math.max(x,list[0]) // not a limit:','','none')).problems.length,1,'a comment without a reason settles nothing')
assert.equal(inspect(around('return Math.max(x,list[0])','','held-back')).problems.length,1,'an id that does not exist settles nothing')
const nested=around('/** Holds back in the middle.\n  * @returns {number} value [mm]\n  * @equation see code\n  * @source assumption\n  * @limits TOLD\n  */\n const inner=()=>Math.max(x,3)\n return inner()','held')
assert.deepEqual(inspect(nested.replace('TOLD','see the outer one')).problems.map(({show})=>show),['held > inner'],'an entry for the outer function does not hide a cap in an inner one')
for(const told of ['see limits: held-back','as `held`'])assert.deepEqual(inspect(nested.replace('TOLD',told)).problems,[],`the inner function may lead to the entry in its own block: ${told}`)
// A module may pass on the list of another one. That list has to name the function as well.
const passedOn=name=>inspect(around('return Math.min(x,5)'),[{id:'far',where:name,what:'a',why:'b',effect:'c',evidence:'assumption'}]).problems
assert.deepEqual(passedOn('held'),[],'the list of the other module settles it')
assert.match(passedOn('another')[0]?.gaps.join()??'nothing',/no entry of limits names it/)
planted+=4
// Code that holds nothing back must stay quiet, or people stop listening to this test.
for(const body of ['let sum=0\n for(let a=0;a<3;a++)sum+=list[a]*x\n return sum','for(let i=0;i<6;i++)for(let j=0;j<6;j++)list[6*i+j]=x\n return x','for(const item of list)x+=item\n return x',
 'if(!list)return null\n return x','return x>5?1:2','return list&&x','let best=Infinity\n for(const item of list)if(item<best)best=item\n return best+x','return x<list.length',
 'let k=list.length\n while(k--)x+=list[k]\n return x',"const text='Math.min(x,5)' // Math.max(x,5)\n return text+x",'return x===3?1:list[0]','if(x<list[0])return list[0]\n return x*2'])
 assert.deepEqual(inspect(around(body,'','none')).problems,[],`nothing is held back here: ${body}`)

for(const unit of ['[mm]','[N/mm2]','[none]','[1/s]','[0 to 1]','[N mm]','[% of hairs]','[3n mm]','[hairs per cm2]','[unit of the entry]','[as named there]','[unit inside `found`]'])assert(unitIn(`pull ${unit}`),unit)
for(const text of ['pull','pull [05-54]','pull [02-C08]','pull [L103-L106]','pull [optional]','pull[mm]','list[3]'])assert(!unitIn(text),text)
assert.throws(()=>inspect('export function open(){'),SyntaxError,'a file that cannot be read is an error, not a pass')
for(const key of ['where','what','why','effect','evidence']){
 assert.equal(inspect(sample.replace(new RegExp(`${key}:'[^']*'`),`${key}:''`)).problems.length>0,true,`an entry of limits without ${key}`)
 planted++
}
// Small faults that the lines above do not reach: old text, new text, and what the test has to say.
const plain=around('return 2*x','','none')
for(const [old,fresh,told] of [
 ['@param {number} x - value [mm]','@param {number} x - [mm]',/no words for x/],
 ['@param {number} x - value [mm]','@param {number} x - value [mm]\n * @param {number} y - value [mm]',/@param y is not an input/],
 ['Holds a value back.','Holds a value back \u2014 always.',/an em-dash/],
 ['@equation see code\n * @source assumption','@equation y = 2x\n * @source none',/an equation, but @source says only none/],
 ['/** Holds a value back.','const steps=[2,3]\n/** Holds a value back.',/no JSDoc block/],
 ['/** Holds a value back.','held.twice=x=>2*x\n/** Holds a value back.',/no JSDoc block/],
 ['held(x,list)','held(x,list=[Math.max(x,3)])',/Math\.max/],
 ["evidence:'derived'","evidence:'obvious'",/not measured, derived or assumption/]]){
 const whole=old.startsWith('evidence')?sample:plain
 assert(whole.includes(old),`the sample holds: ${old}`)
 assert.match(inspect(whole.replace(old,fresh)).problems[0]?.gaps.join()??'nothing',told)
 planted++
}
assert.deepEqual(inspect(`${around('return x*sweeps','elsewhere')}\n/** Rounds of smoothing.\n * @type {number} rounds [none]\n * @equation none\n * @source assumption\n * @limits see held-back\n */\nconst sweeps=25`).problems,[],'a fixed number of rounds may name its entry in its own block')
assert.deepEqual(inspect(plain.replace('@param {number} x - value [mm]','@param {number} x - [x, y, z] [mm]')).problems,[],'the form of a value counts as words')
const made=`${plain}\n/** Twice every length.\n * @returns {number[]} lengths [mm]\n * @equation y = 2 x\n * @source assumption\n * @limits none\n */\nexport const twice=[1,2].map(x=>\n held(x,[]))`
assert.deepEqual(inspect(made).problems,[],'the block of a constant also speaks for the unnamed function that fills it')
assert.deepEqual(inspect(made.slice(0,made.lastIndexOf('/**'))+made.slice(made.lastIndexOf('export'))).problems.map(({gaps})=>gaps),[['no JSDoc block'],['no JSDoc block']],'without a block both are named')
assert.deepEqual(inspect(plain.replace('@equation see code\n * @source assumption','@equation y = 2x\n * @source none, geometry')).problems,[],'"none" with a reason is a source')

// ---------------------------------------------------------------- part 5: the folder

const folder=new URL('./',import.meta.url)
const files=readdirSync(folder,{recursive:true}).filter(name=>/\.m?js$/.test(name)&&(!name.includes('.test.')||name==='docs.test.mjs')).sort()
const sum={files:files.length,functions:0,inShaders:0,classes:0,constants:0,limits:0,cappedLines:0,explainedLines:0,shortCallbacks:0,plantedGapsCaught:planted,withGaps:0}
const ids=new Map()
/** Entries of limits that a module takes over from another file of the folder and exports as its own, as square.js does.
 * @param {string} source - text of the module [none]
 * @returns {object[]|null} the entries of that file, or null when the module takes over none [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits sees only the form import {..., limits, ...} from './name.js' with export {limits, ...}
 */
function takenOver(source){
 const from=/import\s*\{[^}]*\blimits\b[^}]*\}\s*from\s*'\.\/([\w-]+\.js)'/.exec(source)?.[1]
 return from&&/export\s*\{[^}]*\blimits\b/.test(source)?survey(readFileSync(new URL(from,folder),'utf8')).limits.entries:null
}
for(const name of files){
 let found
 try{const text=readFileSync(new URL(name,folder),'utf8');found=inspect(text,takenOver(text))}catch(error){ // not a limit: the error is printed and counts as a gap
  console.log(`lab/scalp/${name}: cannot be read, ${error.message}`)
  sum.withGaps++
  continue
 }
 const {functions,classes,constants,limits,entries,notes,callbacks,problems,loose}=found
 for(const id of (limits?.entries??[]).map(entry=>entry.id)){ // not a limit: a module without limits has no ids
  if(ids.has(id))problems.push({line:limits.line,show:`limits entry ${id}`,gaps:[`the id is also used in ${ids.get(id)}`]})
  ids.set(id,name)
 }
 if(process.argv.includes('--list'))for(const record of [...functions,...loose])for(const {line,what} of record.marks)
  console.log(`${name}:${line} ${record.show}: ${what} -> ${covers(record,entries).join(', ')||'NOT LISTED'}`) // not a limit: words of the list
 for(const {line,show,gaps} of problems)console.log(`lab/scalp/${name}:${line} ${show}: ${gaps.join('; ')}`)
 sum.functions+=functions.length
 sum.inShaders+=functions.filter(({kind})=>kind==='shader').length
 sum.classes+=classes.length
 sum.constants+=constants.length
 sum.limits+=limits?limits.entries.length:0 // not a limit: a module without limits has none to count
 sum.cappedLines+=[...functions,...loose].reduce((count,{marks})=>count+new Set(marks.map(({line})=>line)).size,0)
 sum.explainedLines+=notes
 sum.shortCallbacks+=callbacks
 sum.withGaps+=problems.length
}

// ---------------------------------------------------------------- part 6: the guide

const loaded=await load(folder),numbers=loaded.modules.find(({name})=>name==='evidence.js')?.exports
const pages=guide(loaded),lines=pages.split('\n')
for(const part of pages.split('\n\n').filter(part=>part.startsWith('| ')))
 assert.equal(new Set(part.split('\n').map(row=>row.replaceAll('\\|','').split('|').length)).size,1,`every row has as many cells as its head: ${part.slice(0,99)}`)
for(const {name,exports} of loaded.modules)for(const {id,what} of exports.limits??[]) // not a limit: a module without a list is named below
 assert(lines.some(line=>line.includes(`| \`${id}\` |`)),`${name}: "${what}" is missing in the guide`)
if(numbers){
 for(const [key,{kind,url}] of Object.entries(numbers.evidence)){
  const row=lines.find(line=>line.includes(` \`${key}\` |`))
  assert(row?.includes(`| ${kind} |`)&&row.includes(url.replaceAll('(','%28').replaceAll(')','%29')),`${key}: how sure and the source are in the guide`)
 }
 // Every cell of the three region tables is somewhere in the guide: places in the second column add up to all of them.
 const cells=Object.values(numbers.layerTable).flatMap(Object.values).length+4*Object.keys(numbers.layoutTable).length+Object.keys(numbers.pressTable).length
 const shown=pages.slice(pages.indexOf('## Numbers that change over the head'),pages.indexOf('## Every assumption')).split('\n').filter(line=>/^\| (?!---|Quantity)/.test(line))
 assert.equal(shown.reduce((sum,line)=>sum+line.split(' | ')[1].split('; ').length,0),cells,'every region value is in the guide')
}
// The guide has to work while modules are missing, half written or silent, and has to say so.
const nothing=guide(await load(new URL('fixtures/',folder)))
for(const name of planned)assert(nothing.includes(name),`${name} is missing and the guide has to say so`)
const place=mkdtempSync(join(tmpdir(),'scalp-guide-'))
try{
 writeFileSync(join(place,'cap.js'),"throw Error('half | written')")
 writeFileSync(join(place,'skin.js'),'export const thick=5')
 const half=guide(await load(pathToFileURL(`${place}/`)))
 for(const said of ['Did not load: cap.js (Error: half | written)','No list of limits yet: skin.js','Not written yet: evidence.js'])assert(half.includes(said),said)
}finally{rmSync(place,{recursive:true})}

const stray=strayRows(loaded)
if(stray.length)console.log(`NOTE ${stray.length} research rows are named in the code but have no citation in evidence.js, so a reader cannot look them up: ${stray.map(({row,names})=>`${row} (${names.join(', ')})`).join('; ')}`)
if(sum.withGaps)console.log(`How to fix. A unit stands in square brackets: [mm], [N/mm2], [none], [unit of the entry], [as named there]. An object of options needs a line for each field: @param {number} options.half - half width [mm].
A cap needs an entry in limits that names the function in where, or "@limits see limits: <id>" in its block, or on its line // not a limit: <reason>.`)
console.log(sum.withGaps?'FAIL':'PASS','scalp documentation',{...sum,rowsWithoutCitation:stray.length},loaded.missing.length?`not written yet: ${loaded.missing.join(', ')}`:'every planned module is there')
if(sum.withGaps)process.exitCode=1
