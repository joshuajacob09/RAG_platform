import {lookupYearCell} from './table.js';
import {analyze} from './engine.js';

const filler=new Set(('a an and are as at be been being by can could define describe do does done explain for from give had has have how i in into is it its me much many my of on open or our pdf pdfs document documents file files report reports please tell than that the their these this those to us was we were what when where which who why will with would according about provide says say mentioned summarize summarise summary overview main key points ideas briefly brief concise short overall detailed general takeaways takeaway topics covered following attached uploaded contents long').split(' '));
const equivalents=new Map();
for(const group of [
 'cost fee fees costs price priced pricing charge charges', 'due deadline deadlines',
 'submit submits submitted submitting submission submissions', 'claim claims', 'refund reimbursement reimburse reimbursed reimbursements',
 'mean means meaning', 'require required requires requirements requirement','allow allowed permits permit permitted',
 'cancel cancelling canceled cancellation cancelled','start begins begin starting','end ends ending',
 'renew renewal renewing','spend spending expenditure expenditures','employee employees staff',
 'apply applies applying application','approve approves approved approval','pay payment paid payments',
 'receive received receiving','retain retention retained','encrypt encrypted encryption',
]) for(const word of group.split(' '))equivalents.set(word,group.split(' ')[0]);

function terms(text){
 const expanded=text.replace(/\b(?:retrieval[- ]augmented generation|natural language processing|machine learning|large language models?)\b/gi,phrase=>phrase+' '+phrase.split(/[- ]+/).map(word=>word[0]).join(''));
 const tokens=expanded.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[];
 return [...new Set(tokens.filter(t=>!filler.has(t)).map(t=>equivalents.get(t)??(t.length>4?t.replace(/ies$/,'y').replace(/(?<!s)s$/,''):t)))];
}
const proseEnd=/[.!?。！？]["”’)]?$/;
const listItem=/^(?:[•●▪–-]|\d+[.)])\s*/;
function heading(row){
 return !listItem.test(row.text)&&(!proseEnd.test(row.text)||row.text.endsWith('?'))&&row.cells.length<=2&&row.text.length<85&&row.text.split(/\s+/).length<=9&&!/\d\s*%/.test(row.text);
}
function indexDocument(doc){
 const passages=[],postings=new Map();
 for(const page of doc.pages){
  let title=null,body=[];
  function flush(){
   if(!body.length)return;
   const text=body.map(r=>r.text).join(' ').replace(/(\p{L})-\s+(\p{Ll})/gu,'$1$2');
   const context=title?.text??'';
   const tokens=new Set(terms(context+' '+text));
   const idx=passages.length;
   passages.push({text,context,tokens,page:page.n,cells:[...(title?.cells??[]),...body.flatMap(r=>r.cells)]});
   for(const term of tokens){if(!postings.has(term))postings.set(term,[]);postings.get(term).push(idx)}
   body=[];
  }
  // Use the parser's column-aware reading order for prose; keep geometrical rows for calculations.
  const lines=page.readingRows??page.rows;
  for(let i=0;i<lines.length;i++){
   const row=lines[i],next=lines[i+1],previous=body.at(-1);
   if(heading(row)&&next&&next.y>=row.y&&next.y-row.y<Math.max(row.h*5,60)&&
      (row.text.endsWith(':')||row.text.endsWith('?')||next.h<=row.h*1.05)&&(next.text.length>row.text.length||row.text.endsWith('?')||row.text.endsWith(':')||listItem.test(next.text))){
    flush();title=row;continue;
   }
   if(previous&&(body.length>=5||row.y<previous.y||row.y-previous.y>previous.h*2.3||
     (proseEnd.test(previous.text)&&!listItem.test(row.text))))flush();
   if(title&&(row.y<title.y||row.y-title.y>260))title=null;
   body.push(row);
  }
  flush();
 }
 return {passages,postings};
}
export function prepareDocument(doc){doc.index??=indexDocument(doc);return doc}
const isSummary=/\b(summari[sz]e|summary|overview|key (?:points|takeaways)|main (?:ideas|topics|points)|what (?:is|are) (?:this|these|the) (?:pdfs?|files?|reports?|documents?) about)\b/i;
function selectOverview(index){
 const {passages,postings}=index;
 const ranked=passages.map((p,i)=>{
  // Prefer substantial, distinct statements over headers, repeated footers and page numbers.
  const length=p.text.split(/\s+/).length;
  const weight=[...p.tokens].reduce((n,t)=>n+Math.min(4,(postings.get(t)||[]).length),0);
  return {p,i,score:length>=5?weight/Math.sqrt(length):0};
 }).filter(x=>x.score).sort((a,b)=>b.score-a.score);
 const chosen=[];
 for(const x of ranked){
  if(chosen.some(y=>x.p.text===y.p.text||[...x.p.tokens].filter(t=>y.p.tokens.has(t)).length/Math.max(1,x.p.tokens.size)>.82))continue;
  chosen.push(x);if(chosen.length===3)break;
 }
 return chosen.sort((a,b)=>a.i-b.i);
}
function findPassages(index,keywords,q){
 const {passages,postings}=index,scores=new Map();
 const years=q.match(/(?:19|20)\d{2}/g)||[];
 for(const term of keywords){
  const ids=postings.get(term)||[];
  const weight=1+Math.log((passages.length+1)/(ids.length+1));
  for(const i of ids){const score=scores.get(i)||{i,p:passages[i],hits:0,score:0};score.hits++;score.score+=weight;scores.set(i,score)}
 }
 const wantsNumber=/\b(how many|how much|how long|percentage|price|cost|fee|budget)\b/i.test(q);
 const when=/\b(when|deadline|due date)\b/i.test(q);
 const minHits=Math.min(keywords.length,Math.max(1,Math.ceil(keywords.length*.55)));
 return [...scores.values()].filter(x=>{
  if(x.hits<minHits||years.some(y=>!['fy'+y,y].some(t=>x.p.tokens.has(t))))return false;
  const text=x.p.text;
  if(wantsNumber&&!/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|free|zero|no charge)\b/i.test(text))return false;
  if(when&&/\d|\b(?:after|before|until|within|during|upon|every|annually|immediately|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(text))x.score+=2;
  x.score=(x.score+x.hits/Math.sqrt(Math.max(1,x.p.tokens.size)))*x.hits/keywords.length;
  return true;
 }).sort((a,b)=>b.score-a.score||a.i-b.i);
}
export function answerLibrary(docs,question){
 const q=question.trim();
 if(!q)return [];
 const summary=isSummary.test(q)||/\b(?:tell me about|describe|explain) (?:this|these|the) (?:documents?|files?|pdfs?|reports?)\b/i.test(q);
 const named=docs.filter(d=>q.toLowerCase().includes(d.name.toLowerCase()));
 const search=named.reduce((s,d)=>s.replaceAll(d.name.toLowerCase(),''),q.toLowerCase());
 const keywords=terms(search);
 const results=[];
 for(const doc of named.length?named:docs){
  if(!summary&&/\bmargin|revenue.*share|share.*revenue|revenue mix|longest|shortest|(?:largest|smallest) bar/i.test(q)){
   const calc=analyze(doc.pages,q);
   if(['Chart label','Table calculation','Visual comparison'].includes(calc.kind)){results.push({...calc,doc,score:1e6});continue}
  }
  if(!summary&&/(?:19|20)\d{2}/.test(q)&&!/(?:net|gross|ebitda|profit) margin/i.test(q)){
   const lookup=lookupYearCell(doc.pages,q,terms);
   if(lookup){results.push({...lookup,doc,score:1e5});continue}
  }
  const index=prepareDocument(doc).index;
  const ranked=summary&&!keywords.length?selectOverview(index):findPassages(index,keywords,search);
  const chosen=[];
  for(const x of ranked){
   if(chosen.some(y=>y.p.text===x.p.text)||(!summary&&chosen.length&&x.score<chosen[0].score*.8))continue;
   chosen.push(x);if(chosen.length===(summary?3:2))break;
  }
  if(!chosen.length)continue;
  results.push({kind:summary?'Extractive overview':'Source answer',title:doc.name,
   body:chosen.map(({p},i)=>p.text+' ['+(i+1)+']').join('\n\n'),
   evidence:chosen.map(({p},i)=>({page:p.page,cells:p.cells,label:'Passage '+(i+1)})),score:chosen[0].score,doc});
 }
 return results.sort((a,b)=>b.score-a.score);
}
