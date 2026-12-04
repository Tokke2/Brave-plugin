// Parse only the structured issue fields; issue bodies are untrusted input.
export function parseIssue(body) {
  if (typeof body !== 'string' || body.length > 10000) throw new Error('Ogiltigt ärende');
  const fields = {};
  for (const match of body.matchAll(/^### (Titel|Typ|Källa för granskning)\s*\n+([\s\S]*?)(?=\n### |\s*$)/gm)) {
    if (Object.hasOwn(fields, match[1])) throw new Error('Dubbla fält');
    fields[match[1]] = match[2].trim();
  }
  const title = fields['Titel'];
  const kind = fields['Typ'] === 'Film' ? 'movie' : fields['Typ'] === 'TV-serie' ? 'tv' : null;
  if (!title || title.length > 70 || /[\r\n<>\[\]{}]|https?:|@/i.test(title) || !/[\p{L}\p{N}]/u.test(title) || !kind || !fields['Källa för granskning']) throw new Error('Kontrollera titel, typ och källa');
  return { title, kind };
}
export function addIssue(data, issue, body) {
  if (!Number.isSafeInteger(issue) || issue <= 0 || !Array.isArray(data.entries) || !Array.isArray(data.processedIssues) || data.version !== 1) throw new Error('Ogiltig kunskapsfil');
  if (data.processedIssues.includes(issue)) return data;
  const entry = parseIssue(body);
  const key = entry.title.normalize('NFKC').toLocaleLowerCase('en-US');
  if (!data.entries.some(e => e.kind === entry.kind && e.title.normalize('NFKC').toLocaleLowerCase('en-US') === key)) {
    if (data.entries.length >= 400) throw new Error('Kunskapsfilen är full');
    data.entries.push(entry);
  }
  data.processedIssues.push(issue);
  return data;
}
