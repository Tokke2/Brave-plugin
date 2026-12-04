/**
 * Hittar troliga filmtitlar i de ledtrådar som innehållsskriptet samlar in.
 *
 * Princip: ett klipp innehåller sällan filmens namn i själva bilden, men ofta
 * i titeln, beskrivningen, hashtaggarna, undertexterna eller – framför allt –
 * i kommentarerna där någon redan svarat på frågan. Vi plockar ut kandidater,
 * väger dem efter var de hittades och rangordnar dem. Inget skickas till en
 * AI-tjänst; allt görs lokalt i tillägget.
 *
 * Ren modul utan chrome-beroenden.
 */

const STOPWORDS = new Set(
  `a an and are as at av att be been but by can de den der det die das do du el en er et
   for from fran från had han har have hur i in is it la le like med men my något när och
   of on or our out said så som that the their them then there these they this those till
   to ur us vad var varför vem vi vilken vilket was we were what when where which who why
   will with you your är detta denna här där ju bara också ett en ett eller samt efter
   före över under mot om sådan sådant kommer kom från filmen movie film this scene clip
   name title credits owner original sound subscribe follow comment part episode spoiler`
    .split(/\s+/)
    .filter(Boolean)
);

const GENERIC_KEYS = new Set(
  `shorts short fyp foryou foryoupage viral trending movie movies film films filmer filmklipp
   movieclips movie clip movieclip clips clip reel reels edit edits editvideo tiktok youtube
   instagram subscribe like comment comments credits credit original sound soundtrack part 1
   2 3 4 5 6 7 8 9 10 spoiler spoilers trailer trailers scene scenes whatmovie guess gissa
   vilkenfilm filmtok movietok cinema cine filmtips recommendations funny sad epic best
   moviescene filmscen filmquote quotereels scrolling 4k hd fullhd viralvideo fy fypage
   serie serier series show shows tvserie tvserier season seasons episode episodes avsnitt säsong`
    .split(/\s+/)
    .filter(Boolean)
);

const NOISE_PATTERNS = [
  /\b(?:credits?\s+to|credit\s+to|follow\s+for|like\s+and|comment\s+below|link\s+in\s+bio)\b/i,
  /\b(?:subscribe|prenumerera|gilla|följ|delning|delad|repost)\b/i,
  /\b(?:part|del|episode|avsnitt|pt)\s*\d+\b/i,
  /^(?:what|which|who|where|how|why|vilken|vem|vad|hur|varför)\b/i,
  /^(?:does|do|did|can|could|would|should|is|are|was|were|anyone|anybody|someone|somebody|idk|guess|help|please|no idea|any idea)\b/i,
  /^(?:this|that|these|those|det|den|detta|denna|i|you|we|they|han|hon|de|dom)\b/i,
  /^(?:the\s+)?(?:movie|film|clip|video|scene|question|svar|answer|name|titel|title)\b/i,
  /\b(?:watch|se|kolla|titta)\s+(?:till|the|på|on)\b/i
];

const CONNECTORS = new Set(
  `a an and of the in on to for or at by av och i att de den det en er et das der die du
   el il la le van von del di et från from with without is är 2 3 ii iii`
    .split(/\s+/)
    .filter(Boolean)
);

/** Städar text: tar bort länkar, emoji och överflödiga blanksteg. */
export function cleanText(value) {
  return String(value ?? '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tar bort årtal, hashtaggar och skiljetecken runt en titel. */
export function normalizeTitle(value) {
  let text = cleanText(value)
    .replace(/#[\p{L}\p{N}_]+/gu, ' ')
    .replace(/@[\p{L}\p{N}_.]+/gu, ' ')
    .replace(/\s+(?:part|del|episode|avsnitt)\s*\d+\s*$/iu, '')
    .replace(/^[\s"'«“‘\-:|,.]+/u, '')
    .replace(/[\s"'»”’\-:|,.!?;]+$/u, '')
    .replace(/\s*[([]?(?:19|20)\d{2}[)\]]?\s*$/u, '')
    .replace(/[\s"'»”’\-:|,.!?;]+$/u, '')
    .replace(/\s*[|/]{1,2}\s*.*$/u, '');
  text = cleanText(text);
  return text.slice(0, 70).trim();
}

/** Jämförelsenyckel: gemener, inga diakritiska tecken eller skiljetecken. */
export function titleKey(value) {
  return normalizeTitle(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** #TheDarkKnight → "The Dark Knight", #fight_club → "Fight Club". */
export function splitHashtag(tag) {
  const raw = String(tag || '')
    .replace(/^#+/, '')
    .replace(/_+/g, ' ')
    .trim();
  if (!raw) return '';
  let text = raw
    .replace(/([a-zåäö0-9])([A-ZÅÄÖ])/gu, '$1 $2')
    .replace(/([A-ZÅÄÖ])([A-ZÅÄÖ][a-zåäö])/gu, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/\s/.test(text) && /^[a-zåäö]+$/iu.test(text)) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }
  return text;
}

/** Plockar ut unika hashtaggar ur en text. */
export function extractHashtags(text) {
  const found = String(text || '').match(/#[\p{L}\p{N}_]{2,40}/gu) || [];
  return [...new Set(found)].slice(0, 40);
}

/** Avgör om en sträng ser ut som en filmtitel och inte som brus. */
export function looksLikeTitle(text) {
  const title = normalizeTitle(text);
  if (!title || title.length < 2 || title.length > 70) return false;
  const words = title.split(/\s+/).filter(Boolean);
  if (words.length < 1 || words.length > 7 || !/\p{L}/u.test(title)) return false;
  const key = titleKey(title);
  if (!key || GENERIC_KEYS.has(key)) return false;
  if (NOISE_PATTERNS.some((pattern) => pattern.test(title))) return false;
  const stop = words.filter((word) => STOPWORDS.has(word.toLowerCase())).length;
  if (stop / words.length > 0.66) return false;
  if (words.length === 1 && (STOPWORDS.has(key) || key.length < 3)) return false;
  return true;
}

function trimCandidate(raw) {
  let text = cleanText(raw)
    // Ordgräns krävs: annars äter "in" upp början av "Interstellar".
    .replace(/^(?:the\s+)?(?:movie|film(?:en)?|name|title|namn|titel|från|from|in|i|ur)(?=\s|[:=–\-]|$)\s*[:=–\-]?\s*/iu, '')
    .replace(/(?:#[\p{L}\p{N}_]+|https?:\/\/\S+|subscribe|follow|credits?\s+to|comment\s+below|part\s*\d+)\S*\s*.*$/iu, '')
    .replace(/\s*[,;|]\s*.*$/u, ' ')
    .replace(/\s*\b(?:is|are|är|heter|from|från|called|som)\b\s*$/iu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return normalizeTitle(text);
}

const LABEL_PATTERNS = [
  // "movie: The Matrix", "serie: Severance", "filmen heter Fight Club"
  /\b(?:movie|film|filmen|filmtitel|movie\s*name|filmnamn|serie|serien|tv.?serie|series|show|title|titel)\b\s*(?:name|namn|title|titel)?\s*(?:is|are|är|heter|called|:|=|–|-)\s*([^.!?\n|]{2,70})/giu,
  // "from The Matrix (1999)", "ur serien Severance", "scene from Alien"
  /\b(?:scene|clip|klipp|avsnitt)?\s*(?:from|från|ur|comes\s+from|kommer\s+från|in\s+the\s+(?:movie|show|series)|i\s+(?:filmen|serien))\s+(?:movie|film|filmen|serie|serien|show|series)?\s*[:«"“']?\s*((?:[Tt]he\s+)?[^.!?\n,;:|]{2,70})/giu,
  // "det är från filmen X", "this is from the movie X"
  /\b(?:det|den|this|it)\s+(?:är|is|kommer\s+från|comes\s+from)\s+(?:filmen|the\s+movie|from|från)?\s*([^.!?\n,;:|]{2,70})/giu,
  // "vilken film är detta? The Matrix", "what movie is this from? Alien"
  /\b(?:what|which|vilken|vilket)\s+(?:movie|film)\b[^?\n]{0,40}\?\s*([^.!?\n|]{2,70})/giu
];

/**
 * Kandidater ur ett textelement med tillhörande vikt.
 * @param {string} text
 * @param {{allowLineGuesses?: boolean}} options Sätt false för repliker, där
 *        vanliga versala ord annars misstas för filmtitlar.
 */
export function extractFromText(text, options = {}) {
  const allowLineGuesses = options.allowLineGuesses !== false;
  const source = String(text || '');
  const found = [];

  const addPhrase = (raw, weight, hasYear = false) => {
    const full = trimCandidate(raw);
    if (!full) return;
    found.push({ title: full, weight, hasYear });
    // "This is Interstellar right" ska också ge kandidaten "Interstellar".
    const words = full.split(/\s+/);
    for (let size = 1; size <= Math.min(3, words.length - 1); size += 1) {
      const shorter = normalizeTitle(words.slice(0, size).join(' '));
      if (shorter && shorter !== full) {
        found.push({ title: shorter, weight: weight * 0.8, hasYear });
      }
    }
  };

  for (const pattern of LABEL_PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      addPhrase(match[1], 3);
    }
  }

  // Citattecken runt en titel: "The Matrix" eller «Fight Club».
  const quoted = /["«“'‘]([^"»”'’]{2,70})["»”'’]/gu;
  let match;
  while ((match = quoted.exec(source)) !== null) {
    addPhrase(match[1], 2.6);
  }

  // Ord direkt före ett årtal: "Parasite (2019)".
  const withYear = /([\p{L}\p{N}'’\-\s]{2,70}?)\s*\((?:19|20)\d{2}\)/gu;
  while ((match = withYear.exec(source)) !== null) {
    const words = cleanText(match[1]).split(/\s+/).slice(-4).join(' ');
    addPhrase(words, 2.4, true);
  }

  // Hashtaggar: #TheDarkKnight men inte #fyp.
  for (const tag of extractHashtags(source)) {
    found.push({ title: trimCandidate(splitHashtag(tag)), weight: 2 });
  }

  if (allowLineGuesses) {
    // Hela korta rader – vanligt i kommentarer ("The Shawshank Redemption").
    for (const line of source.split(/[\n.!?]+/)) {
      const candidate = trimCandidate(line);
      if (!candidate || /[?!]/u.test(line)) continue;
      if (candidate.split(/\s+/).length > 6) continue;
      if (!/^[A-ZÅÄÖ]/u.test(candidate) && !/\(/.test(line)) continue;
      found.push({ title: candidate, weight: 1.5 });
    }

    // Följder av versala ord, plus suffix ("... from The Matrix").
    const withoutTags = source.replace(/#[\p{L}\p{N}_]+/gu, ' ');
    for (const span of titleSpans(withoutTags)) {
      found.push({ title: trimCandidate(span), weight: 0.8 });
      const words = span.split(/\s+/);
      for (let size = 2; size <= Math.min(4, words.length - 1); size += 1) {
        const suffix = words.slice(-size).join(' ');
        if (/^[A-ZÅÄÖ]/u.test(suffix)) {
          found.push({ title: trimCandidate(suffix), weight: 0.6 });
        }
      }
    }
  }

  return found.filter((item) => item.title && looksLikeTitle(item.title));
}

function titleSpans(text) {
  const tokens = String(text || '').split(/\s+/);
  const spans = [];
  let current = [];
  const flush = () => {
    if (current.length >= 2) spans.push(current.join(' '));
    current = [];
  };
  for (const raw of tokens) {
    const token = raw
      .replace(/^[^\p{L}\p{N}]+/u, '')
      .replace(/[^\p{L}\p{N}'’\-]+$/u, '');
    const plain = token.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (!plain) {
      flush();
      continue;
    }
    const upper = /^[A-ZÅÄÖ]/u.test(token);
    if (upper || (current.length && (CONNECTORS.has(plain) || /^\d+$/u.test(plain)))) {
      current.push(token);
    } else {
      flush();
      if (upper) current.push(token);
    }
  }
  flush();
  return spans;
}

const FIELDS = [
  ['title', 1.5],
  ['description', 1.2],
  ['manual', 1.3],
  ['comments', 1.1],
  ['hashtags', 1.2],
  ['captions', 0.7],
  ['transcript', 0.6],
  ['channel', 0.25]
];

/**
 * Rangordnar troliga filmtitlar.
 * @param {object} clues Rådata från innehållsskriptet.
 * @param {number} limit Max antal gissningar.
 */
export function rankCandidates(clues, limit = 6) {
  const data = clues && typeof clues === 'object' ? clues : {};
  const map = new Map();

  for (const [field, fieldWeight] of FIELDS) {
    const values = field === 'comments' || field === 'hashtags'
      ? (Array.isArray(data[field]) ? data[field] : [])
      : [data[field]];
    values.forEach((value, index) => {
      const text = typeof value === 'string' ? value : '';
      if (!text.trim()) return;
      const bestPerKey = new Map();
      const extractionOptions = {
        allowLineGuesses: field !== 'transcript' && field !== 'captions'
      };
      for (const item of extractFromText(text, extractionOptions)) {
        const key = titleKey(item.title);
        if (!key) continue;
        const previous = bestPerKey.get(key);
        if (!previous || item.weight > previous.weight) {
          bestPerKey.set(key, { item, snippet: cleanText(text).slice(0, 120) });
        }
      }
      for (const [key, { item, snippet }] of bestPerKey) {
        let entry = map.get(key);
        if (!entry) {
          entry = {
            title: item.title,
            key,
            score: 0,
            mentions: 0,
            fields: new Set(),
            comments: 0,
            evidence: [],
            hasYear: false
          };
          map.set(key, entry);
        }
        entry.score += fieldWeight * item.weight;
        entry.hasYear ||= Boolean(item.hasYear);
        const fieldId = `${field}:${index}`;
        if (!entry.fields.has(fieldId)) {
          entry.fields.add(fieldId);
          entry.mentions += 1;
          if (field === 'comments') entry.comments += 1;
          if (entry.evidence.length < 2) entry.evidence.push(snippet);
        }
      }
    });
  }

  const ranked = [...map.values()].map((entry) => {
    let score = entry.score;
    if (entry.comments >= 2) score += Math.min(entry.comments - 1, 4) * 1.6;
    if (entry.hasYear) score += 1;
    if (entry.fields.has('title:0') && entry.comments >= 1) score += 1.5;
    if (entry.key.length < 4) score -= 0.5;
    return {
      title: entry.title,
      key: entry.key,
      score: Math.round(score * 10) / 10,
      mentions: entry.mentions,
      comments: entry.comments,
      confidence: score >= 6 ? 'high' : score >= 3 ? 'medium' : 'low',
      evidence: entry.evidence,
      hasYear: entry.hasYear
    };
  });

  ranked.sort((a, b) =>
    b.score - a.score || b.comments - a.comments || a.title.length - b.title.length
  );

  // Rensa bort varianter av samma titel: "Interstellar right" och "Matrix" när
  // "Interstellar" respektive "The Matrix" redan ligger högre upp.
  const kept = [];
  for (const candidate of ranked) {
    const redundant = kept.some((top) =>
      candidate.key.startsWith(`${top.key} `) ||
      top.key.endsWith(` ${candidate.key}`) ||
      (top.key.length > candidate.key.length && top.key.startsWith(`${candidate.key} `))
    );
    if (!redundant) kept.push(candidate);
  }
  return kept.slice(0, Math.max(0, limit));
}

/** Väljer den replik ur undertexterna som är mest användbar att söka på. */
export function pickQuote(clues) {
  const data = clues && typeof clues === 'object' ? clues : {};
  const blocks = [
    ['transcript', 3],
    ['captions', 2.4],
    ['description', 1.4],
    ['manual', 1.4],
    ['comments', 0.8]
  ];
  let best = '';
  let bestScore = 0;
  for (const [field, weight] of blocks) {
    const values = field === 'comments'
      ? (Array.isArray(data.comments) ? data.comments : [])
      : [data[field]];
    for (const value of values) {
      if (typeof value !== 'string') continue;
      for (const raw of value.split(/[\n.!?]+/)) {
        const line = cleanText(raw)
          .replace(/#[\p{L}\p{N}_]+/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const words = line.split(/\s+/).filter(Boolean);
        if (words.length < 3 || words.length > 28 || line.length < 12 || line.length > 180) continue;
        if (/^(?:subscribe|follow\s+(?:for|me|us|@)|credits?|comment\s+below|link\s+in\s+bio|prenumerera)/i.test(line)) continue;
        if (/^(?:does|do|did|can|could|would|anyone|anybody|someone|somebody|help|please|i think|i bet|vilken|vem|vad|någon|vet)\b/i.test(line)) continue;
        if (/^(?:movie|film|filmen|title|titel|name|namn)\s*[:=]/i.test(line)) continue;
        const score = weight * (1 + Math.min(words.length, 16) / 20) +
          Math.min(line.length, 160) / 100;
        if (score > bestScore) {
          bestScore = score;
          best = line;
        }
      }
    }
  }
  return best;
}

/** Bygger sökfrågan som används till Google/IMDb/TMDb-länkarna. */
export function buildSearchQuery(clues, candidate) {
  const data = clues && typeof clues === 'object' ? clues : {};
  if (candidate && candidate.title) return `"${candidate.title}" film eller serie`;
  const quote = pickQuote(data);
  if (quote) return `"${quote}" film eller serie`;
  const bits = cleanText([data.title, data.description].filter(Boolean).join(' '))
    .replace(/#[\p{L}\p{N}_]+/gu, ' ')
    .split(/\s+/)
    .slice(0, 12)
    .join(' ');
  return bits ? `${bits} vilken film eller serie` : 'vilken film eller serie är detta klipp från';
}

/** Kort sammanfattning av insamlade ledtrådar till panelen. */
export function summarizeClues(clues) {
  const data = clues && typeof clues === 'object' ? clues : {};
  const comments = Array.isArray(data.comments) ? data.comments : [];
  const hashtags = Array.isArray(data.hashtags) ? data.hashtags : [];
  return {
    comments: comments.length,
    hashtags: hashtags.length,
    transcriptChars: String(data.transcript || '').length,
    captionsChars: String(data.captions || '').length,
    hasFrame: Boolean(data.frame),
    hasTitle: Boolean(data.title),
    hasDescription: Boolean(data.description),
    hasTranscript: Boolean(data.transcript || data.captions)
  };
}
