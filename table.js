// Conservative lookup for a named row and year in a digital PDF table.
const yearPattern=/^(?:FY\s*)?((?:19|20)\d{2})$/i;
const amount=/^\(?[-+−]?\s*[$€£₹]?\s*\d[\d,.]*\s*(?:%|[kmb])?\)?$/i;

export function lookupYearCell(pages,question,terms){
 if(/\b(?:change|compare|highest|lowest|increase|decrease|difference|why|growth|sum|combined)\b/i.test(question))return null;
 const requested=[...new Set(question.match(/(?:19|20)\d{2}/g)||[])];
 if(requested.length!==1)return null;
 const keywords=new Set(terms(question));
 const matches=[];
 for(const page of pages){
  let years=[];
  for(const row of page.rows){
   const headers=row.cells.filter(c=>yearPattern.test(c.text.trim()));
   if(headers.length>=2){years=headers;continue}
   if(!years.length)continue;
   const header=years.find(c=>c.text.includes(requested[0]));if(!header)continue;
   const values=row.cells.filter(c=>amount.test(c.text.trim()));
   if(!values.length){years=[];continue}
   const label=row.cells.filter(c=>c.x<years[0].x-8&&!amount.test(c.text));
   const name=label.map(c=>c.text).join(' '),keys=terms(name);
   if(!keys.length||!keys.every(k=>keywords.has(k)))continue;
   const aligned=values.filter(c=>{
    const distance=h=>Math.min(Math.abs(c.x-h.x),Math.abs(c.x+c.w-h.x-h.w));
    return distance(header)<Math.max(30,header.w)&&years.every(h=>h===header||distance(header)<distance(h));
   });
   if(aligned.length===1){
    const cell=aligned[0];matches.push({kind:'Table lookup',title:name,body:name+' · '+header.text+': '+cell.text,
     evidence:[{page:page.n,label:header.text+' · '+cell.text,cells:[...label,header,cell]}]});
   }
  }
 }
 return matches.length===1?matches[0]:null;
}
