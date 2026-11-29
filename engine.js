// Coordinates are in a scale-one PDF.js viewport, with the origin at top left.
const words=s=>s.toLowerCase().match(/[a-z0-9]+/g)||[];
const stop=new Set('what which who the a an are was is were by for did to of in it and how much report show me as on with does why'.split(' '));
const tokens=s=>words(s).filter(w=>!stop.has(w)).map(w=>w.replace(/s$/,''));
export function groupRows(items){
 const rows=[];
 for(const item of [...items].sort((a,b)=>a.y-b.y||a.x-b.x)){
  const last=rows.at(-1);
  if(last && Math.abs(item.y-last.y)<Math.max(2,Math.min(item.h,last.h)*.42))last.cells.push(item);
  else rows.push({y:item.y,h:item.h,cells:[item]});
 }
 return rows.map(row=>({...row,cells:row.cells.sort((a,b)=>a.x-b.x),text:row.cells.map(c=>c.text).join(' ')}));
}
const numeric=s=>/^[-+−]?(?:\d[\d,]*)(?:\.\d+)?\s*%$/.test(s.trim());
const value=c=>Number(c.text.replace(/[% ,]/g,'').replace('−','-'));
function overlap(q,s){const a=new Set(tokens(q)),b=new Set(tokens(s));return [...a].filter(w=>b.has(w)).length}
function matches(q,s){return tokens(s).length>0&&tokens(s).every(w=>tokens(q).includes(w))}
function hit(page,cells){return {page:page.n,cells:cells.map(({x,y,w,h,text})=>({x,y,w,h,text}))}}
export function analyze(pages,question,plain=false){
 const q=question.trim(),rows=pages.flatMap(p=>p.rows.map((row,i)=>({p,row,i})));
 const no={title:'Insufficient evidence',body:'No supported answer was found in the indexed text. Try a segment name, a printed label, or a phrase from the report.',evidence:[],kind:'Abstained'};
 if(!q||!rows.length)return no;
 const quotes=()=>{
  const wanted=new Set(tokens(q));let best=null,score=1;
  for(const item of rows){const found=new Set(tokens(item.row.text).filter(w=>wanted.has(w)));if(found.size>score){best=item;score=found.size}}
  return best?{kind:plain?'Text baseline':'Passage match',title:plain?'Closest text passage':'Relevant source passage',body:best.row.text,evidence:[{label:'Source passage',...hit(best.p,best.row.cells)}]}:no;
 };
 if(plain)return quotes();
 if(/longest|shortest|largest bar|smallest bar/i.test(q)){
  const possible=pages.filter(p=>p.bars?.length>1&&p.rows.some(r=>overlap(q,r.text)>=2));
  if(possible.length!==1)return no;
  const p=possible[0],ordered=[...p.bars].sort((a,b)=>(/shortest|smallest/i.test(q)?1:-1)*(a.bar.w-b.bar.w));
  if(Math.abs(ordered[0].bar.w-ordered[1].bar.w)<3)return no;
  const winner=ordered[0];
  return {kind:'Visual comparison',title:winner.label.text,body:'The horizontal bars share a starting point. Their relative lengths support this comparison; the chart does not establish an exact amount.',evidence:[{label:'Compare bar lengths',...hit(p,ordered.flatMap(b=>[b.label,b.bar]))}]};
 }
 if(/margin/i.test(q)&&!/(gross|net|profit margin|ebitda)/i.test(q)){
  const groups=[];
  for(const p of pages){let headers=null,block=[];
   for(const row of p.rows){const years=row.cells.filter(c=>/^(?:FY\s*)?(?:19|20)\d\d$/i.test(c.text));
    if(years.length>=2){headers=years;block=[];groups.push({p,headers,block});continue}
    if(!headers)continue;
    const nums=row.cells.filter(c=>numeric(c.text)),labels=row.cells.filter(c=>c.x<headers[0].x-10&&!numeric(c.text));
    if(!nums.length||!labels.length){if(block.length)headers=null;continue}
    const cols=headers.map(h=>nums.slice().sort((a,b)=>Math.abs(a.x-h.x)-Math.abs(b.x-h.x))[0]);
    if(new Set(cols).size!==cols.length||cols.some((c,i)=>Math.abs(c.x-headers[i].x)>Math.max(55,c.w)))continue;
    block.push({name:labels.map(c=>c.text).join(' '),labels,cols});
   }}
  const candidates=groups.filter(g=>g.block.length&&g.p.rows.some(r=>/operating margin/i.test(r.text)));
  if(candidates.length!==1)return no;
  const {p,headers,block}=candidates[0],years=headers.map(h=>+h.text.match(/\d{4}/)[0]),asked=(q.match(/(?:19|20)\d{2}/g)||[]).map(Number);
  if(asked.some(y=>!years.includes(y)))return no;
  const sorted=[...new Set(asked.length?asked:years)].sort(),latest=years.indexOf(sorted.at(-1)),prior=years.indexOf(sorted.at(-2));
  const change=/increase|improv|change|growth|gain|difference|decreas|declin|fell|drop/i.test(q),highest=/largest|highest|greatest|most|biggest|lowest|smallest|least/i.test(q);
  if(change&&(prior<0||sorted.length!==2))return no;
  const named=block.filter(r=>matches(q,r.name));if(!highest&&named.length!==1)return no;
  const score=r=>value(r.cols[latest])-(change?value(r.cols[prior]):0);
  const descending=!/lowest|smallest|least/i.test(q);
  const losses=/decreas|declin|fell|drop/i.test(q);
  const rankedRows=[...(named.length?named:block)].sort((a,b)=>(descending!==losses?1:-1)*(score(b)-score(a)));const best=rankedRows[0];
  if(change&&losses&&score(best)>=0)return no;
  if(highest&&rankedRows.length>1&&score(best)===score(rankedRows[1]))return no;
  const refs=(change?[prior,latest]:[latest]).map(i=>({label:headers[i].text+' · '+best.cols[i].text,...hit(p,[...best.labels,headers[i],best.cols[i]])}));
  return {kind:'Table calculation',title:best.name,body:change?'Operating margin moved from '+best.cols[prior].text+' to '+best.cols[latest].text+', a change of '+score(best).toFixed(1)+' percentage points.':'Operating margin was '+best.cols[latest].text+' in '+headers[latest].text+'.',evidence:refs};
 }
 if(/share|mix/i.test(q)&&/revenue/i.test(q)){
  for(const {p,row} of rows){const ns=row.cells.filter(c=>numeric(c.text));const labels=row.cells.filter(c=>!numeric(c.text));if(ns.length===1&&matches(q,labels.map(c=>c.text).join(' '))&&p.rows.some(r=>/revenue share/i.test(r.text))&&(q.match(/(?:19|20)\d{2}/g)||[]).every(y=>p.rows.some(r=>/revenue share/i.test(r.text)&&r.text.includes(y))))return {kind:'Chart label',title:ns[0].text+' of revenue',body:row.text+'. This value is printed alongside the chart.',evidence:[{label:'Printed chart label',...hit(p,row.cells)}]}}return no;
 }
 if(/how many|how much|percentage|\bprice\b|\btotal\b/i.test(q))return no;
 return quotes();
}
