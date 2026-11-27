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
