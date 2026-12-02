export const limits = Object.freeze({ rounds: 3, sources: 8, excerpt: 680, question: 500, query: 180, name: 100 });
const shortText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const sourceID = value => typeof value === 'string' && /^S[1-8]$/.test(value);
const validSearch = value => value.action === 'search' && shortText(value.query, limits.query);
const validInspect = value => value.action === 'inspect' && sourceID(value.source);
const normalize = value => value.replace(/\s+/g, ' ').trim().toLowerCase();

export function validInput(input) {
  if (!input || !shortText(input.question, limits.question) ||
      !Array.isArray(input.sources) || input.sources.length > limits.sources ||
      !Array.isArray(input.history) || input.history.length >= limits.rounds) return false;
  const ids = new Set();
  for (const s of input.sources) {
    if (!s || !sourceID(s.id) || ids.has(s.id) || !shortText(s.file, limits.name) ||
        !shortText(s.text, limits.excerpt) || !Number.isInteger(s.page) || s.page < 1 || s.page > 120) return false;
    ids.add(s.id);
  }
  return input.history.every(h => h && (validSearch(h) || (validInspect(h) && ids.has(h.source))));
}

export function readDecision(raw, input) {
  if (raw?.action === 'abstain') return {action: 'abstain'};
  if (raw?.action === 'answer' && Array.isArray(raw.claims) && raw.claims.length > 0 && raw.claims.length <= 5) {
    const claims = [];
    for (const claim of raw.claims) {
      const source = input.sources.find(s => s.id === claim?.source);
      if (!source || !shortText(claim.text, 600) || !shortText(claim.quote, limits.excerpt) ||
          !normalize(source.text).includes(normalize(claim.quote))) return null;
      claims.push({text: claim.text.trim(), source: source.id, quote: claim.quote.trim()});
    }
    return {action: 'answer', claims};
  }
  if (!raw || input.history.length >= limits.rounds - 1) return null;
  if (validSearch(raw) && ![input.question, ...input.history.map(h => h.query || '')].some(q => normalize(q) === normalize(raw.query))) {
    return {action: 'search', query: raw.query.trim()};
  }
  if (validInspect(raw) && input.sources.some(s => s.id === raw.source) && !input.history.some(h => h.source === raw.source)) {
    return {action: 'inspect', source: raw.source};
  }
  return null;
}
