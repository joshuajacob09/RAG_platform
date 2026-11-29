import test from 'node:test';
import assert from 'node:assert/strict';
import {answerLibrary} from './library.js';
function documentWith(name,text){
 const cells=[{x:10,y:10,w:240,h:12,text}];
 return {name,pages:[{n:1,rows:[{text,cells,y:10,h:12}]}]};
}
test('questions retrieve specific evidence across PDFs, including one-term definitions and numbers',()=>{
 const docs=[documentWith('Schedule','The migration deadline is 15 September.'),documentWith('Budget','The migration budget is 4200 dollars.'),documentWith('Glossary','Idempotency means repeating a request produces the same effect.')];
 assert.deepEqual(answerLibrary(docs,'What is the migration budget?').map(r=>r.doc.name),['Budget']);
 assert.match(answerLibrary(docs,'How much is the migration budget?')[0].body,/4200/);
 assert.match(answerLibrary(docs,'Explain idempotency')[0].body,/same effect/);
 assert.equal(answerLibrary(docs,'Summarize the documents').length,3);
 assert.equal(answerLibrary(docs,'Who discovered plutonium?').length,0);
});

function pageOf(lines){
 return {n:1,rows:lines.map((text,i)=>({text,y:30*i,h:12,cells:[{x:15,y:30*i,h:12,w:250,text}]}))};
}
test('search includes the answer beneath a section heading, handles inflection, and stays on topic',()=>{
 const doc={name:'Expenses.pdf',pages:[pageOf(['VPN access','Employees can request VPN access through the service desk.','Reimbursement deadline','Claims must be submitted within 30 days.'])]};
 assert.match(answerLibrary([doc],'When is the reimbursement deadline?')[0].body,/within 30 days/);
 assert.match(answerLibrary([doc],'How long do I have to submit a claim?')[0].body,/30 days/);
 assert.doesNotMatch(answerLibrary([doc],'Summarize VPN access')[0].body,/claims/i);
});
test('year lookup follows aligned headers, rejects missing years and honors an explicit file name',()=>{
 const page=pageOf(['','']);
 for(const [i,entries] of [['Service','2025','2024'],['Renewal fee','$160','$90']].entries()){
  const row=page.rows[i];row.cells=entries.map((text,j)=>({text,x:20+110*j,w:40,h:12,y:row.y}));row.text=entries.join(' ');
 }
 const doc={name:'Fees.pdf',pages:[page]};
 assert.match(answerLibrary([doc],'What was the renewal fee in 2024?')[0].body,/\$90/);
 assert.equal(answerLibrary([doc],'What was the renewal fee in 2022?').length,0);
 assert.equal(answerLibrary([doc,documentWith('Other.pdf','The renewal fee for 2024 was $15.')],'Summarize Other.pdf').length,1);
});
test('FAQ questions carry short answers and a plain-language summary can span a file',()=>{
 const doc={name:'Guide',pages:[pageOf(['When is enrollment due?','By 1 August.','Students can register through the course portal.'])]};
 assert.match(answerLibrary([doc],'When is enrollment due?')[0].body,/1 August/);
 assert.ok(answerLibrary([doc],'Give me a brief summary of the uploaded document').length);
});
test('common abbreviations retrieve expanded terminology',()=>{
 const doc={name:'Intro',pages:[pageOf(['Retrieval-augmented generation combines retrieval with generation.'])]};
 assert.match(answerLibrary([doc],'What is RAG?')[0].body,/combines retrieval/);
});
