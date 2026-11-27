import {analyze} from './engine.js';

const filler=new Set('a an and are as at be by can could define describe do does explain for from give how i in is it me of on our please tell than that the these this to was what when where which who why will with would much many my file pdf document documents'.split(' '));
const equivalent=new Map(Object.entries({costs:'cost',price:'cost',fee:'cost',fees:'cost',deadline:'due',deadlines:'due',means:'mean',defined:'mean',definition:'mean'}));
function terms(text){
 return [...new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>!filler.has(w)).map(w=>equivalent.get(w)||w.replace(/([^s])s$/,'$1')))];
}
function passages(doc){
 return doc.pages.flatMap(p=>{
  const out=[];let rows=[];
  const flush=()=>{if(!rows.length)return;const text=rows.map(r=>r.text).join(' ');out.push({doc,page:p.n,text,terms:new Set(terms(text)),cells:rows.flatMap(r=>r.cells)});rows=[]};
  for(const row of p.rows){const prev=rows.at(-1);
   if(prev&&(rows.length>=4||row.y-prev.y>prev.h*1.85||Math.abs(row.h-prev.h)>2||/[.!?]$/.test(prev.text)))flush();
   rows.push(row);
  }
  flush();return out;
 });
}
export function answerLibrary(docs,question){
 const results=[];
 const summary=/\b(summarize|summarise|summary|overview|key points|main ideas|what (?:is|are).{0,32}about)\b/i.test(question);
 const keywords=terms(question);
 for(const doc of docs){
  const add=(r)=>results.push({...r,doc});
  if(!summary&&/margin|revenue (share|mix)|share of revenue|longest|shortest/i.test(question)){
   const calc=analyze(doc.pages,question);
   if(['Chart label','Table calculation','Visual comparison'].includes(calc.kind)){add(calc);continue}
  }
  const blocks=doc.blocks??=passages(doc);
  const freq=new Map();for(const b of blocks)for(const w of b.terms)freq.set(w,(freq.get(w)||0)+1);
  const quantitative=/how (many|much)|\b(total|percentage|price|cost)\b/i.test(question);
  const ranked=blocks.map((b,index)=>{
   const hits=keywords.filter(w=>b.terms.has(w));
   let score=hits.reduce((n,w)=>n+Math.log(1+(blocks.length+1)/(1+freq.get(w))),0);
   if(quantitative&&!/\d/.test(b.text))score=0;
   if(hits.length<Math.max(Math.min(2,keywords.length),Math.ceil(keywords.length*.45)))score=0;
   return {b,index,score};
  }).filter(({b,score})=>summary?(b.text.length>=32&&b.text.split(/\s+/).length>=6):score>0);
  if(!summary)ranked.sort((a,b)=>b.score-a.score||a.index-b.index);
  const chosen=[];for(const r of ranked){if(chosen.some(x=>x.b.text===r.b.text))continue;chosen.push(r);if(chosen.length===(summary?3:2))break}
  if(chosen.length)add({kind:summary?'Extractive overview':'Source answer',title:doc.name,body:chosen.map(({b},i)=>b.text+' ['+(i+1)+']').join('\n\n'),evidence:chosen.map(({b},i)=>({page:b.page,cells:b.cells,label:'Passage '+(i+1)})),score:chosen[0].score});
 }
 return results.sort((a,b)=>(b.score??Infinity)-(a.score??Infinity));
}
