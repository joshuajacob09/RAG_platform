import {groupRows} from './engine.js';
import {readChart} from './visual.js';
export async function indexPDF(doc,createCanvas,onProgress){
 const pages=[];
 for(let n=1;n<=doc.numPages;n++){
  onProgress?.(n,doc.numPages);
  const p=await doc.getPage(n),v=p.getViewport({scale:1}),content=await p.getTextContent();
  const items=content.items.filter(i=>i.str?.trim()).map(i=>{
   const [x,base]=v.convertToViewportPoint(i.transform[4],i.transform[5]);
   return {text:i.str.trim(),x,y:base-i.height*.82,w:i.width,h:i.height};
  });
  const page={n,width:v.width,height:v.height,rows:groupRows(items)};
  if(createCanvas && page.width*page.height<4000000 && page.rows.some(r=>/chart|bar lengths|relative expenditure/i.test(r.text)))page.bars=await readChart(doc,page,createCanvas);
  // If prose appears in two aligned columns, index each column in reading order.
  const split=new Map();
  for(const row of page.rows){
   for(let i=1;i<row.cells.length;i++){
    const left=row.cells[i-1],right=row.cells[i];
    if(right.x-left.x-left.w>v.width*.045&&right.x>v.width*.43&&right.x<v.width*.7&&
       row.cells.slice(0,i).some(c=>/\p{L}{3}/u.test(c.text))&&row.cells.slice(i).some(c=>/\p{L}{3}/u.test(c.text))){
     split.set(row,i);break;
    }
   }
  }
  if(split.size>=3){
   const boundary=Math.min(...[...split].map(([r,i])=>r.cells[i].x))-3;
   const section=[];const reading=[];
   function finish(){for(const right of [false,true])for(const r of section){
    const cells=r.cells.filter(c=>(c.x>=boundary)===right);if(cells.length)reading.push({...r,cells,text:cells.map(c=>c.text).join(' ')});
   }section.length=0}
   for(const r of page.rows){if(r.cells.some(c=>c.x<boundary&&c.x+c.w>boundary+6)){finish();reading.push(r)}else section.push(r)}
   finish();page.readingRows=reading;
  }
  pages.push(page);
  p.cleanup();
 }
 return pages;
}
export const questions=[
 ['Margin change','Which business segment had the largest year-over-year increase in operating margin?','Cloud Services',1],
 ['Highest margin','Which segment had the highest operating margin in FY2025?','Industrial Systems',1],
 ['Revenue mix','What was the Cloud Services share of revenue?','48%',2],
 ['Reporting note','What do prior-year figures exclude for comparability?','discontinued operations',[1,3]],
 ['Visual comparison','Which segment has the longest capital expenditure bar?','Industrial Systems',4],
 ['Undisclosed amount','How much capital expenditure did Industrial Systems report?','',0],
 ['Missing figure','What is the total share price?','',0]
];
export function passes(result,expected,page){
 return page===0 ? result.kind==='Abstained' : (result.title+' '+result.body).toLowerCase().includes(expected.toLowerCase())&&result.evidence.some(e=>[].concat(page).includes(e.page));
}
