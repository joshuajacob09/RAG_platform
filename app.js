import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import workerURL from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

import {analyze} from './engine.js';
import {research} from './agent-client.js';
import {indexPDF,questions,passes} from './parser.js';
GlobalWorkerOptions.workerSrc=workerURL;
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el};
let doc=null,pages=[],page=1,zoom=1,active=null,renderId=0,renderTask=null,samplePages=null;
const canvasFor=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const sampleURL='/northline.pdf';
const isSmall=()=>window.matchMedia('(max-width:820px)').matches;
const pdfOptions={
 isEvalSupported:false,cMapUrl:'/pdfjs/cmaps/',cMapPacked:true,
 standardFontDataUrl:'/pdfjs/standard_fonts/',wasmUrl:'/pdfjs/wasm/',iccUrl:'/pdfjs/iccs/'
};
const searchWorker=new Worker(new URL('./retrieval-worker.js',import.meta.url),{type:'module'});
const pending=new Map();
let workerSequence=0,answerVersion=0,workerFailure=null,indexing=false,painted=null;
function requestSearch(operation,data){
 if(workerFailure)return Promise.reject(workerFailure);
 const id=++workerSequence;
 return new Promise((resolve,reject)=>{
  pending.set(id,{resolve,reject});searchWorker.postMessage({id,operation,...data});
 });
}
searchWorker.onmessage=({data})=>{
 const call=pending.get(data.id);if(!call)return;
 pending.delete(data.id);if(data.error)call.reject(new Error(data.error));else call.resolve(data.result);
};
searchWorker.onerror=()=>{
 workerFailure=new Error('Document search stopped. Reload the workspace and reopen your PDFs.');
 for(const call of pending.values())call.reject(workerFailure);pending.clear();$('notice').textContent=workerFailure.message;
};
function scrollEvidence(){
 const stage=$('stage'),target=$('overlay').querySelector('.lit');if(!target)return;
 if(isSmall())stage.scrollIntoView({block:'center'});
 stage.scrollTop=Math.max(0,target.offsetTop-stage.clientHeight*.35);
}
function drawHighlights(){
 const layer=$('overlay');layer.replaceChildren();
 if(active?.page!==page)return;
 const p=pages[page-1];
 for(const cell of active.cells){const mark=make('div','','lit');Object.assign(mark.style,{left:(cell.x-2)/p.width*100+'%',top:(cell.y-2)/p.height*100+'%',width:(cell.w+4)/p.width*100+'%',height:(cell.h+4)/p.height*100+'%'});layer.append(mark)}
}
async function paint(focus=false){
 if(!doc||$('desk').hidden)return;
 const id=++renderId;renderTask?.cancel();const p=await doc.getPage(page);if(id!==renderId)return;
 const v=p.getViewport({scale:1}),stage=$('stage'),width=Math.max(170,(stage.clientWidth-parseFloat(getComputedStyle(stage).paddingLeft)*2)*zoom),scale=width/v.width;
 if(painted?.doc===doc&&painted.page===page&&painted.width===width){drawHighlights();if(focus)scrollEvidence();return}
 const paper=$('paper'),canvas=document.createElement('canvas'),dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(8000000/(v.width*v.height*scale*scale))),viewport=p.getViewport({scale:scale*dpr});
 paper.style.width=width+'px';paper.style.height=(v.height*scale)+'px';canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 $('pagenum').textContent=page+' / '+doc.numPages;$('prev').disabled=page===1;$('next').disabled=page===doc.numPages;$('scale').textContent=zoom===1?'Fit':Math.round(100*zoom)+'%';
 $('minus').disabled=zoom<=.75;$('plus').disabled=zoom>=2;
 renderTask=p.render({canvasContext:canvas.getContext('2d'),viewport});
 try{await renderTask.promise}catch(e){if(e.name==='RenderingCancelledException')return;throw e}
 if(id!==renderId)return;
 painted={doc,page,width};renderTask=null;paper.querySelector('canvas').replaceWith(canvas);drawHighlights();$('pagecaption').textContent='Document preview · Page '+page;
 if(focus)scrollEvidence();else stage.scrollTop=0;
}
async function render(focus=false){
 try{await paint(focus)}catch(e){if(e.name!=='RenderingCancelledException'&&e.name!=='AbortException')$('notice').textContent='Could not display this page: '+e.message}
}
const library=[];
let selected=null;
function select(entry,evidence=null){
 if(selected!==entry)zoom=1;
 selected=entry;doc=entry.pdf;pages=entry.pages;page=evidence?.page||1;active=evidence;
 $('picker').value=String(entry.id);$('docname').textContent=entry.name;
 $('docmeta').textContent='Uploaded PDF'+' · '+doc.numPages+' pages';
}
let researchController;
function sourceButton(doc, evidence, text, pressed=false){
 const b=make('button',text);
 b.setAttribute('aria-pressed',pressed);
 b.onclick=()=>{
  $('answer').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));
  select(doc,evidence);render(true);
 };
 return b;
}
function localAnswer(el,results){
 if(!results.length){
  active=null;drawHighlights();el.append(make('h3','Insufficient evidence'),make('p','No matching answer found in the open PDFs. Try a term from the text. Scanned pages need OCR before searching.'));return;
 }
 let first=null;
 for(const result of results){
  const doc=library.find(d=>d.id===result.docId);
  const content=make('section','','reveal');content.append(make('span',result.kind,'cap'),make('h3',result.title),make('p',result.body,'bodytext'));
  const refs=make('div','','sources');
  for(const e of result.evidence){
   refs.append(sourceButton(doc,e,doc.name+' · '+e.label+' · p. '+e.page,!first));
   first??={doc,e};
  }
  content.append(refs);el.append(content);
 }
 if(first){select(first.doc,first.e);render(false)}
}
function agentAnswer(el,{decision,refs}){
 if(decision.action==='abstain'){
  active=null;drawHighlights();
  el.append(make('h3','Insufficient evidence'),make('p','The retrieved excerpts did not support an answer to this question.'));return;
 }
 el.append(make('h3','Answer from your PDFs'));
 for(const [i,claim] of decision.claims.entries()){
  const {doc,evidence}=refs.get(claim.source),section=make('section','','claim reveal');
  const sources=make('div','','sources');
  sources.append(sourceButton(doc,evidence,doc.name+' · p. '+evidence.page,i===0));
  section.append(make('p',claim.text),make('blockquote',claim.quote),sources);
  el.append(section);
  if(i===0){select(doc,evidence);render(false)}
 }
}
async function showAnswer(q,useAI=false){
 researchController?.abort();
 const version=++answerVersion,el=$('answer'),controller=new AbortController();
 researchController=controller;
 const update=message=>{if(version===answerVersion)el.replaceChildren(make('p',message))};
 update('Searching the open PDFs…');
 const ids=library.map(d=>d.id),search=question=>requestSearch('query',{ids,question});
 let results;
 try{results=await search(q)}catch(e){update(e.message);return}
 if(version!==answerVersion)return;
 if(useAI){
  try{
   const result=await research({question:q,initial:results,docs:library,search,signal:controller.signal,status:update});
   if(version===answerVersion){el.replaceChildren();agentAnswer(el,result)}
   return;
  }catch(e){
   if(version!==answerVersion)return;
   const reason=e.name==='TimeoutError'?'The AI request timed out.':e.message;
   el.replaceChildren(make('p',reason+' Showing local search results.','fallback'));
  }
 }else el.replaceChildren();
 localAnswer(el,results);
}
function ask(q){$('query').value=q;showAnswer(q)}
let nextId=0;
async function openPDFs(files){
 if(indexing||!files.length)return;indexing=true;answerVersion++;researchController?.abort();
 const errors=[],added=[];let position=0;
 $('upload').disabled=$('submit').disabled=$('ask-ai').disabled=true;
 try{
  for(const file of files){
   let task;
   try{
    $('notice').textContent='Reading '+file.name+' ('+(++position)+' of '+files.length+')'+'…';
    if(file.size>24*1024*1024)throw Error('exceeds 24 MB');
    task=getDocument({...pdfOptions,data:new Uint8Array(await file.arrayBuffer())});
    const pdf=await task.promise;if(pdf.numPages>120)throw Error('exceeds 120 pages');
    if([...library,...added].some(d=>d.name===file.name&&d.pdf.fingerprints[0]===pdf.fingerprints[0])){
     errors.push(file.name+' is already open.');await task.destroy();task=null;continue;
    }
    const name=file.name;
    const pages=await indexPDF(pdf,canvasFor,(n,total)=>{$('notice').textContent='Indexing '+name+' · page '+n+' of '+total});
    const id=++nextId;await requestSearch('add',{doc:{id,name,pages}});
    added.push({id,name,pdf,pages});task=null;
    if(!pages.some(p=>p.rows.length))errors.push(file.name+' has no selectable text.');
   }catch(e){errors.push(file.name+': '+e.message);if(task)await task.destroy()}
  }
  if(added.length){
   library.push(...added);$('picker').replaceChildren(...library.map(d=>new Option(d.name,String(d.id))));
   select(added[0]);$('suggestions').replaceChildren();$('query').value='';
   $('empty').hidden=true;$('desk').hidden=!$('eval').hidden;
   const b=make('button','Summarize open PDFs');b.onclick=()=>ask('Summarize the open PDFs');$('suggestions').append(b);$('answer').replaceChildren(make('p','Ask a question across '+library.length+' open PDF'+(library.length===1?'':'s')+'.'));await render()
  }
 }finally{indexing=false;$('notice').textContent=errors.join(' ');$('upload').disabled=false;$('submit').disabled=$('ask-ai').disabled=!doc}
}
$('picker').onchange=()=>{select(library.find(d=>d.id===Number($('picker').value)));render()};
$('ask-ai').onclick=()=>{const q=$('query').value.trim();if(q&&doc&&!indexing)showAnswer(q,true);else $('query').focus()};
$('form').onsubmit=e=>{e.preventDefault();if(doc&&!indexing&&$('query').value.trim())showAnswer($('query').value.trim())};
$('upload').onclick=()=>$('file').click();$('file').onchange=()=>{const files=Array.from($('file').files);$('file').value='';if(files.length){tab(false);openPDFs(files)}};
$('prev').onclick=()=>{if(page>1){page--;render()}};$('next').onclick=()=>{if(page<doc.numPages){page++;render()}};for(const [id,delta] of [['plus',.25],['minus',-.25]])$(id).onclick=()=>{zoom=Math.min(2,Math.max(.75,zoom+delta));render()};
let timer;window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!$('desk').hidden)render()},120)});
function tab(evalMode){$('desk').hidden=evalMode||!doc;$('empty').hidden=evalMode||!!doc;$('eval').hidden=!evalMode;$('workspace').setAttribute('aria-pressed',!evalMode);$('evaluation').setAttribute('aria-pressed',evalMode);$('heading').textContent=evalMode?'Method comparison':'Explore a PDF';$('subtitle').textContent=evalMode?'Inspect the answer, source, and timing for each benchmark question.':'Find passages in PDFs with selectable text. For supported financial reports, compare figures and trace answers to their source.';if(!evalMode)requestAnimationFrame(()=>render())}
$('workspace').onclick=()=>tab(false);$('evaluation').onclick=()=>tab(true);
$('run').onclick=async()=>{
 const b=$('run');b.disabled=true;
 try{if(!samplePages){const d=await getDocument({...pdfOptions,url:sampleURL}).promise;try{samplePages=await indexPDF(d,canvasFor)}finally{await d.loadingTask.destroy()}}
 await requestSearch('add',{doc:{id:0,name:'Northline Group',pages:samplePages}});
 const counts=[0,0];$('cases').replaceChildren();
 for(const [,q,expected,n] of questions){const details=make('details','','case');details.append(make('summary',q));
 for(const [i,plain] of [false,true].entries()){
  const t=performance.now();
  const a=plain?analyze(samplePages,q,true):(await requestSearch('query',{ids:[0],question:q}))[0]??{title:'Insufficient evidence',kind:'Abstained',body:'No supported answer.',evidence:[]};
  const ms=performance.now()-t,ok=passes(a,expected,n);counts[i]+=Number(ok);
  details.append(make('p',(plain?'Text baseline':'Workspace')+' · '+(ok?'Pass':'Miss')+' · '+ms.toFixed(2)+' ms'),make('small',a.title+' — '+a.body+' '+a.evidence.map(e=>'p. '+e.page).join(', ')));
 };$('cases').append(details)}
 $('metrics').textContent='Layout-aware '+counts[0]+'/'+questions.length+' passed · Text baseline '+counts[1]+'/'+questions.length+' passed';
 }catch(e){$('metrics').textContent=e.message}finally{b.disabled=false}
};
$('query').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('form').requestSubmit()}});
