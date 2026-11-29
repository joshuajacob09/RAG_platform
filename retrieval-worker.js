import {answerLibrary,prepareDocument} from './library.js';

const documents=new Map();
self.onmessage=({data})=>{
 const {id,operation}=data;
 try{
  let result;
  if(operation==='add'){
   documents.set(data.doc.id,prepareDocument(data.doc));
  }else if(operation==='remove'){
   documents.delete(data.docId);
  }else if(operation==='query'){
   result=answerLibrary(data.ids.map(k=>documents.get(k)).filter(Boolean),data.question)
    .map(({doc,...answer})=>({...answer,docId:doc.id}));
  }
  self.postMessage({id,result});
 }catch(error){self.postMessage({id,error:error.message})}
};
