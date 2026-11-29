// Identify solid, chromatic horizontal bars below labels in a page raster.
// Require shared baselines and distinctly different lengths; stay silent on other chart types.
export function detectBars(image,rows){
 const {width,height,data}=image;
 function span(y){
  let start=0,longest=null,prev='';
  for(let x=0;x<=width;x++){
   const i=(y*width+x)*4,r=data[i],g=data[i+1],b=data[i+2];
   const key=x<width&&Math.max(r,g,b)-Math.min(r,g,b)>35&&Math.min(r,g,b)<150?1+((r>>4)*256+(g>>4)*16+(b>>4)):0;
   if(key!==prev||x===width){if(prev&&x-start>40&&(!longest||x-start>longest.w))longest={x:start,w:x-start,color:prev};start=x;prev=key}
  }
  return longest;
 }
 const bars=[];
 for(const row of rows){
  if(row.cells.length!==1||row.text.length>46||/\d/.test(row.text))continue;
  const label=row.cells[0],end=Math.min(height-4,Math.ceil(label.y+label.h+25));
  for(let y=Math.ceil(label.y+label.h);y<end;y++){
   const bar=span(y);if(!bar||Math.abs(bar.x-label.x)>5)continue;
   const below=span(y+3);if(!below||bar.x!==below.x||bar.w!==below.w||bar.color!==below.color)continue;
   bars.push({label,bar:{...bar,y,h:5,text:'Printed bar'}});break;
  }
 }
 return bars.filter(b=>bars.filter(other=>Math.abs(other.bar.x-b.bar.x)<4&&other.bar.color===b.bar.color).length>=2);
}
export async function readChart(doc,page,createCanvas){
 const p=await doc.getPage(page.n),v=p.getViewport({scale:1}),canvas=createCanvas(Math.ceil(v.width),Math.ceil(v.height));
 const ctx=canvas.getContext('2d');await p.render({canvasContext:ctx,viewport:v}).promise;
 return detectBars(ctx.getImageData(0,0,canvas.width,canvas.height),page.rows);
}
