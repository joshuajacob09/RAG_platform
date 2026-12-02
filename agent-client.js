import { limits, readDecision } from './agent-protocol.js';

function passageText(result, evidence) {
  const cells = evidence.cells.map(c => c.text || '').filter(Boolean).join(' ');
  if (result.kind === 'Visual comparison' || result.kind === 'Chart label') {
    return [cells, 'Layout result', result.title, result.body].join(' · ');
  }
  return cells;
}

function nearbyRows(doc, evidence) {
  const rows = doc.pages[evidence.page - 1].rows;
  const y = evidence.cells[0]?.y;
  const at = rows.findIndex(row => Math.abs(row.y - y) <= 4);
  if (at < 0) return null;
  const nearby = rows.slice(Math.max(0, at - 2), at + 4);
  return {page:evidence.page, label:'Nearby rows', cells:nearby.flatMap(row => row.cells),
    text:nearby.map(row => row.cells.map(c => c.text).join(' | ')).join('\n')};
}

export async function research({question, initial, docs, search, signal, status, send = fetch}) {
  const sources = [], refs = new Map(), history = [];
  function add(doc, evidence, raw) {
    const text = raw.trim().slice(0, limits.excerpt);
    if (!text || sources.length >= limits.sources || sources.some(s =>
      refs.get(s.id).doc.id === doc.id && s.page === evidence.page && s.text === text)) return;
    const id = 'S' + (sources.length + 1);
    sources.push({id, file:doc.name.slice(0, limits.name), page:evidence.page, text});
    refs.set(id, {doc, evidence});
  }
  function addResults(results, budget) {
    const stop = Math.min(limits.sources, sources.length + budget);
    // Take one hit per file before a second passage from the same file.
    for (let index = 0; results.some(r => r.evidence.length > index); index++) {
      for (const result of results) {
        const evidence = result.evidence[index];
        const doc = docs.find(d => d.id === result.docId);
        if (doc && evidence) add(doc, evidence, passageText(result, evidence));
        if (sources.length >= stop) return;
      }
    }
  }
  addResults(initial, 4);
  for (let round = 0; round < limits.rounds; round++) {
    signal.throwIfAborted();
    status(round === 0 ? 'Reviewing the available evidence…' : 'Checking the new evidence…');
    const input = {question, sources, history};
    const response = await send('/api/answer', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(input),
      signal:AbortSignal.any([signal, AbortSignal.timeout(22000)])
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || 'AI answers are temporarily unavailable.');
    const decision = readDecision(data, input);
    if (!decision) throw new Error('The response could not be traced to its sources.');
    if (decision.action === 'abstain' || decision.action === 'answer') return {decision, refs};
    history.push(decision);
    if (decision.action === 'search') {
      status('Searching the open PDFs again…');
      addResults(await search(decision.query), 2);
    } else {
      status('Inspecting nearby page rows…');
      const {doc, evidence} = refs.get(decision.source);
      const nearby = nearbyRows(doc, evidence);
      if (nearby) add(doc, nearby, nearby.text);
    }
  }
  throw new Error('The search reached its step limit.');
}
