import test from 'node:test';
import assert from 'node:assert/strict';
import {research} from './agent-client.js';
import {handleAnswer} from './server/groq.js';
import {reserveCall} from './server/usage.js';
import {BlobPreconditionFailedError} from '@vercel/blob';

const input = {question:'When are claims due?', history:[], sources:[
  {id:'S1',file:'Policy.pdf',page:1,text:'Submit claims within 30 days.'}
]};
const post = value => new Request('https://example.org/api/answer', {
  method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(value)
});
const model = decision => Response.json({choices:[{message:{content:JSON.stringify(decision)}}]});
const grounded = {action:'answer',claims:[{text:'The deadline is 30 days.',source:'S1',quote:'within 30 days'}]};
const options = {key:'test', reserve:async()=>true, send:async()=>model(grounded)};

test('accepts answers with a real source and an exact quote', async () => {
  assert.deepEqual(await (await handleAnswer(post(input), options)).json(), grounded);
  for(const change of [{source:'S4'},{quote:'within 45 days'}]){
    const altered = {...grounded,claims:[{...grounded.claims[0],...change}]};
    assert.equal((await handleAnswer(post(input), {...options,send:async()=>model(altered)})).status,502);
  }
});

test('rejects invalid requests, repeats and tool use on the final turn', async () => {
  assert.equal((await handleAnswer(post({...input,sources:[...input.sources,...input.sources]}),options)).status,400);
  assert.equal((await handleAnswer(post({...input,question:'x'.repeat(32100)}),options)).status,400);
  for(const [history, query] of [[[],input.question],[[{action:'search',query:'late claims'},{action:'inspect',source:'S1'}],'exceptions']]){
    const response = await handleAnswer(post({...input,history}),{...options,send:async()=>model({action:'search',query})});
    assert.equal(response.status,502);
  }
  assert.equal((await handleAnswer(post(input), {...options,send:async()=>model({action:'abstain'})})).status,200);
});

test('missing key, exhausted quota and quota outage never contact the provider', async () => {
  let calls=0;
  for(const [overrides,expected] of [[{key:''},503],[{reserve:async()=>false},429],[{reserve:async()=>{throw Error()}},503]]){
    const response=await handleAnswer(post(input),{...options,...overrides,send:async()=>{calls++;return model(grounded)}});
    assert.equal(response.status,expected);
  }
  assert.equal(calls,0);
  assert.equal((await handleAnswer(post(input),{...options,send:async()=>new Response(null,{status:429})})).status,429);
});

test('provider can search a second file, inspect adjacent table rows, and cite the new evidence', async () => {
  const row=(text,y)=>({y,cells:[{x:0,y,h:10,w:100,text}]});
  const rows=[row('New claims deadline',10),row('After January 1: 15 days.',24)];
  const doc={id:2,name:'Amendment.pdf',pages:[{rows}]};
  let turns=0;
  const send=async(url,init)=>handleAnswer(post(JSON.parse(init.body)),{...options,send:async(_,call)=>{
    const context=JSON.parse(JSON.parse(call.body).messages[1].content);
    turns++;
    if(turns===1){assert.equal(context.sources.length,0);return model({action:'search',query:'new claims deadline'})}
    if(turns===2){assert.equal(context.sources[0].file,'Amendment.pdf');return model({action:'inspect',source:'S1'})}
    assert.equal(context.toolsAvailable,false);
    assert.match(context.sources[1].text,/15 days/);
    return model({action:'answer',claims:[{text:'Claims are due in 15 days after January 1.',source:'S2',quote:'After January 1: 15 days.'}]});
  }});
  const result=await research({question:input.question,initial:[],docs:[doc],signal:new AbortController().signal,
    status:()=>{}, send, search:async q=>{
      assert.equal(q,'new claims deadline');
      return [{docId:2,kind:'Source answer',evidence:[{page:1,cells:rows[0].cells,label:'Passage 1'}]}];
    }});
  assert.equal(turns,3);assert.equal(result.decision.action,'answer');
  assert.equal(result.refs.get('S2').doc,doc);assert.equal(result.refs.get('S2').evidence.cells.length,2);
});

test('concurrent quota reservations respect the shared limit',async()=>{
  let stored=null;
  const read=async()=>stored===null?null:{stream:String(stored),blob:{etag:String(stored)}};
  const write=async(path,body,config)=>{
    if(stored!==null&&config.ifMatch!==String(stored)) throw new BlobPreconditionFailedError();
    stored=Number(body);
  };
  const outcomes=await Promise.all(Array.from({length:3},()=>reserveCall({read,write,limit:2})));
  assert.equal(outcomes.filter(Boolean).length,2);assert.equal(stored,2);
});
