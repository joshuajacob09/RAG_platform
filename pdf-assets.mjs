// PDF.js requests these files on demand for documents with non-embedded fonts,
// predefined character maps, color profiles, or compressed image streams.
import { cp, mkdir } from 'node:fs/promises';
await mkdir('public/pdfjs',{recursive:true});
for(const directory of ['cmaps','standard_fonts','wasm','iccs']){
 await cp('node_modules/pdfjs-dist/'+directory,'public/pdfjs/'+directory,{recursive:true});
}
await cp('node_modules/pdfjs-dist/LICENSE','public/pdfjs/LICENSE');
