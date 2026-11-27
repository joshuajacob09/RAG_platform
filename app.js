import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import workerURL from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {analyze} from './engine.js';
import {indexPDF,questions,passes} from './parser.js';
GlobalWorkerOptions.workerSrc=workerURL;
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el};
let doc=null,pages=[],page=1,zoom=1,active=null,renderId=0,loadId=0,renderTask=null,samplePages=null;
const canvasFor=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const sampleURL='/northline.pdf';
const isSmall=()=>window.matchMedia('(max-width:820px)').matches;
function drawHighlights(){
 const layer=$('overlay');layer.replaceChildren();
 if(active?.page!==page)return;
 const p=pages[page-1];
 for(const cell of active.cells){const mark=make('div','','lit');Object.assign(mark.style,{left:(cell.x-2)/p.width*100+'%',top:(cell.y-2)/p.height*100+'%',width:(cell.w+4)/p.width*100+'%',height:(cell.h+4)/p.height*100+'%'});layer.append(mark)}
}
async function render(focus=false){
 if(!doc)return;
 const id=++renderId;renderTask?.cancel();const p=await doc.getPage(page);if(id!==renderId)return;
 const v=p.getViewport({scale:1}),stage=$('stage'),width=Math.max(170,(stage.clientWidth-parseFloat(getComputedStyle(stage).paddingLeft)*2)*zoom),scale=width/v.width;
 const paper=$('paper'),canvas=document.createElement('canvas'),dpr=Math.min(2,devicePixelRatio||1),viewport=p.getViewport({scale:scale*dpr});
 paper.style.width=width+'px';paper.style.height=(v.height*scale)+'px';canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 $('pagenum').textContent=page+' / '+doc.numPages;$('prev').disabled=page===1;$('next').disabled=page===doc.numPages;$('scale').textContent=zoom===1?'Fit':Math.round(100*zoom)+'%';
 $('minus').disabled=zoom<=.75;$('plus').disabled=zoom>=2;
 renderTask=p.render({canvasContext:canvas.getContext('2d'),viewport});
 try{await renderTask.promise}catch(e){if(e.name==='RenderingCancelledException')return;throw e}
 if(id!==renderId)return;
 paper.querySelector('canvas').replaceWith(canvas);drawHighlights();$('pagecaption').textContent='Document preview · Page '+page;
 if(focus){const target=$('overlay').querySelector('.lit');if(target){if(isSmall())stage.scrollIntoView({block:'center'});stage.scrollTop=Math.max(0,target.offsetTop-stage.clientHeight*.35)}}else stage.scrollTop=0;
}
function showAnswer(q){
 const result=analyze(pages,q),el=$('answer');el.replaceChildren();active=null;
 const content=make('div','','reveal');content.append(make('span',result.kind,'cap'),make('h3',result.title),make('p',result.body,'bodytext'));
 const refs=make('div','','sources');
 result.evidence.forEach((e,i)=>{const b=make('button',e.label+' · p. '+e.page);b.setAttribute('aria-pressed',i===0?'true':'false');b.onclick=()=>{refs.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));active=e;page=e.page;render(true)};refs.append(b)});
 content.append(refs);el.append(content);active=result.evidence[0]||null;if(active)page=active.page;render(false);
}
function ask(q){$('query').value=q;showAnswer(q)}
async function openPDF(file){
 const id=++loadId;$('notice').textContent='Reading page layout…';$('submit').disabled=true;
 let candidate=null;
 try{
  if(file&&file.size>24*1024*1024)throw Error('Choose a PDF smaller than 24 MB.');
  candidate=await getDocument(file?{data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}:{url:sampleURL,isEvalSupported:false}).promise;
  if(candidate.numPages>120)throw Error('Choose a PDF with at most 120 pages.');
  const next=await indexPDF(candidate,canvasFor);
  if(id!==loadId){await candidate.loadingTask.destroy();return}
  renderId++;renderTask?.cancel();const old=doc;doc=candidate;candidate=null;pages=next;page=1;zoom=1;active=null;if(old)await old.loadingTask.destroy();
  $('docname').textContent=file?file.name:'Northline Group';$('docmeta').textContent=(file?'Uploaded PDF':'Sample · FY2025 annual review')+' · '+doc.numPages+' pages';$('sample').hidden=!file;
  $('suggestions').replaceChildren();$('notice').textContent='';
  if(!file){samplePages=pages;for(const i of [0,2,4,3]){const [label,q]=questions[i],b=make('button',label);b.onclick=()=>ask(q);$('suggestions').append(b)}ask(questions[0][1])}
  else{$('query').value='';$('answer').replaceChildren(make('p','Ask about a labeled figure or a passage in this report.'));if(!pages.some(p=>p.rows.length))$('notice').textContent='This PDF has no selectable text. You can view the pages; analysis requires a digital PDF with text labels.';await render();}
 }catch(err){if(candidate)await candidate.loadingTask.destroy();if(id===loadId)$('notice').textContent='Could not open report. '+err.message}
 finally{if(id===loadId)$('submit').disabled=!doc}
}
$('form').onsubmit=e=>{e.preventDefault();if(doc&&$('query').value.trim())showAnswer($('query').value.trim())};
$('upload').onclick=()=>$('file').click();$('file').onchange=()=>{const f=$('file').files[0];if(f){tab(false);openPDF(f)}$('file').value=''};
$('sample').onclick=()=>openPDF();$('prev').onclick=()=>{if(page>1){page--;render()}};$('next').onclick=()=>{if(page<doc.numPages){page++;render()}};for(const [id,delta] of [['plus',.25],['minus',-.25]])$(id).onclick=()=>{zoom=Math.min(2,Math.max(.75,zoom+delta));render()};
let timer;window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!$('desk').hidden)render()},120)});
function tab(evalMode){$('desk').hidden=evalMode;$('eval').hidden=!evalMode;$('workspace').setAttribute('aria-pressed',!evalMode);$('evaluation').setAttribute('aria-pressed',evalMode);$('heading').textContent=evalMode?'Method comparison':'Explore a PDF';$('subtitle').textContent=evalMode?'Inspect the answer, source, and timing for each benchmark question.':'Find passages in PDFs with selectable text. For supported financial reports, compare figures and trace answers to their source.';if(!evalMode)requestAnimationFrame(()=>render())}
$('workspace').onclick=()=>tab(false);$('evaluation').onclick=()=>tab(true);
$('run').onclick=async()=>{
 const b=$('run');b.disabled=true;
 try{if(!samplePages){const d=await getDocument(sampleURL).promise;try{samplePages=await indexPDF(d,canvasFor)}finally{await d.loadingTask.destroy()}}
 const counts=[0,0];$('cases').replaceChildren();
 for(const [,q,expected,n] of questions){const details=make('details','','case');details.append(make('summary',q));
 [false,true].forEach((plain,i)=>{const t=performance.now(),a=analyze(samplePages,q,plain),ms=performance.now()-t,ok=passes(a,expected,n);counts[i]+=Number(ok);details.append(make('p',(plain?'Text baseline':'Layout-aware')+' · '+(ok?'Pass':'Miss')+' · '+ms.toFixed(2)+' ms'),make('small',a.title+' — '+a.body+' '+a.evidence.map(e=>'p. '+e.page).join(', ')))});$('cases').append(details)}
 $('metrics').textContent='Layout-aware '+counts[0]+'/'+questions.length+' passed · Text baseline '+counts[1]+'/'+questions.length+' passed';
 }catch(e){$('metrics').textContent=e.message}finally{b.disabled=false}
};
openPDF();
