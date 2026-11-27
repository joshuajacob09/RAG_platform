import {groupRows} from './engine.js';
import {readChart} from './visual.js';
export async function indexPDF(doc,createCanvas){
 const pages=[];
 for(let n=1;n<=doc.numPages;n++){
  const p=await doc.getPage(n),v=p.getViewport({scale:1}),content=await p.getTextContent();
  const items=content.items.filter(i=>i.str?.trim()).map(i=>{
   const [x,base]=v.convertToViewportPoint(i.transform[4],i.transform[5]);
   return {text:i.str.trim(),x,y:base-i.height*.82,w:i.width,h:i.height};
  });
  const page={n,width:v.width,height:v.height,rows:groupRows(items)};
  if(createCanvas && page.width*page.height<4000000 && page.rows.some(r=>/chart|bar lengths|relative expenditure/i.test(r.text)))page.bars=await readChart(doc,page,createCanvas);
  pages.push(page);
 }
 return pages;
}
export const questions=[
 ['Margin change','Which business segment had the largest year-over-year increase in operating margin?','Cloud Services',1],
 ['Highest margin','Which segment had the highest operating margin in FY2025?','Industrial Systems',1],
 ['Revenue mix','What was the Cloud Services share of revenue?','48%',2],
 ['Reporting note','What do prior-year figures exclude for comparability?','discontinued operations',1],
 ['Visual comparison','Which segment has the longest capital expenditure bar?','Industrial Systems',4],
 ['Undisclosed amount','How much capital expenditure did Industrial Systems report?','',0],
 ['Missing figure','What is the total share price?','',0]
];
export function passes(result,expected,page){
 return page===0 ? result.kind==='Abstained' : (result.title+' '+result.body).toLowerCase().includes(expected.toLowerCase())&&result.evidence.some(e=>e.page===page);
}
