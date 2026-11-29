import {createCanvas} from '@napi-rs/canvas';
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';import {analyze} from './engine.js';import {indexPDF,questions,passes} from './parser.js';
test('parse real sample bytes, calculate with evidence, and compare retrieval methods',async()=>{
 const pdf=await getDocument({data:new Uint8Array(await readFile('public/northline.pdf')),useSystemFonts:true}).promise;
 try{const pages=await indexPDF(pdf,createCanvas);for(const [,q,expected,p] of questions){const a=analyze(pages,q);assert(passes(a,expected,p),q+' '+JSON.stringify(a));for(const e of a.evidence)assert(e.cells.every(c=>c.w>0&&c.h>0))}
 assert.match(analyze(pages,questions[0][1]).body,/5.5 percentage points/);assert.equal(analyze(pages,'Which segment had the highest margin in 2012?').kind,'Abstained');
 const baseline=questions.filter(([,q,s,p])=>passes(analyze(pages,q,true),s,p));console.log('Baseline passed',baseline.length,'of',questions.length);
 }finally{await pdf.loadingTask.destroy()}
});

test('workspace retrieval answers the financial fixtures and attributes a repeated quote to a valid page',async()=>{
 const {answerLibrary}=await import('./library.js');
 const task=getDocument({data:new Uint8Array(await readFile('public/northline.pdf')),useSystemFonts:true});
 try{
  const pages=await indexPDF(await task.promise,createCanvas);
  const doc={name:'Northline',pages};
  for(const [,q,expected,source] of questions){
   const result=answerLibrary([doc],q)[0];
   assert(result?passes(result,expected,source):source===0,q);
  }
  assert.equal(answerLibrary([doc],'Which segment had the lowest operating margin in FY2025?')[0].title,'Consumer Products');
 }finally{await task.destroy()}
});
