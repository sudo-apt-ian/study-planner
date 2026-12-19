import type {
  FeynmanReviewResponse,
  FeynmanSuggestedCard,
  AiTutorLanguage,
} from '../schemas/ai.js';

const STOP_WORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'almost', 'alone', 'along', 'already',
  'also', 'always', 'among', 'another', 'around', 'because', 'become', 'before', 'being',
  'below', 'between', 'both', 'cannot', 'could', 'doing', 'during', 'either', 'every',
  'first', 'found', 'from', 'further', 'having', 'however', 'important', 'including',
  'inside', 'instead', 'itself', 'known', 'large', 'later', 'least', 'makes', 'making',
  'means', 'might', 'never', 'often', 'other', 'others', 'outside', 'people', 'point',
  'really', 'right', 'several', 'should', 'simple', 'simply', 'since', 'small', 'something',
  'still', 'study', 'their', 'there', 'these', 'thing', 'things', 'think', 'those',
  'through', 'today', 'together', 'under', 'until', 'using', 'usually', 'value', 'various',
  'where', 'which', 'while', 'without', 'would', 'write', 'years', 'young',
  // Common Tagalog connectors
  'dahil', 'hindi', 'iyong', 'kapag', 'kaysa', 'lamang', 'maging', 'marami', 'naman',
  'natin', 'ngunit', 'niyang', 'paano', 'parang', 'pero', 'pwede', 'sabi', 'sila',
  'siya', 'tapos', 'tulad', 'tungkol', 'upang', 'yung',
]);

const JARGON_HINTS = new Set([
  'abstraction', 'algorithmic', 'asynchronous', 'polymorphism', 'encapsulation',
  'idempotent', 'idempotency', 'serialization', 'deserialization', 'denormalization',
  'normalization', 'orthogonality', 'heuristic', 'paradigm', 'epistemology',
  'photosynthesis', 'electromagnetism', 'thermodynamics', 'homeostasis',
  'mitochondria', 'stoichiometry', 'jurisprudence', 'consequently', 'furthermore',
  'nevertheless', 'notwithstanding', 'ubiquitous', 'juxtaposition', 'implementation',
  'architecture', 'infrastructure', 'methodology', 'functionality', 'optimization',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/gi, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ''))
    .filter(Boolean);
}

function extractKeyTerms(text: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const word of tokenize(text)) {
    if (word.length < 4 || STOP_WORDS.has(word) || /^\d+$/.test(word)) continue;
    if (!seen.has(word)) {
      seen.add(word);
      terms.push(word);
    }
  }
  return terms;
}

export function analyzeFeynmanLocally(input: {
  topic: string;
  explanation: string;
  referenceAnswer?: string;
  language?: AiTutorLanguage;
}): FeynmanReviewResponse {
  const tl = input.language === 'tl';
  const explanation = input.explanation.trim();
  const words = tokenize(explanation);
  const wordCount = words.length;

  const sentences = explanation
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const sentenceCount = Math.max(1, sentences.length);
  const avgSentenceLen = wordCount / sentenceCount;

  const hasAnalogy =
    /\b(like|imagine|think of|for example|e\.g\.|such as|analogy|parang|halimbawa|isipin)\b/i.test(
      explanation,
    );
  const hasCauseWhy = /\b(because|so that|therefore|which means|causes|dahil|kaya)\b/i.test(
    explanation,
  );

  // Spot complex / jargon words
  const topicWords = new Set(tokenize(input.topic));
  const jargonSet = new Set<string>();
  for (const w of words) {
    if (topicWords.has(w)) continue;
    if (JARGON_HINTS.has(w) || (w.length >= 12 && !STOP_WORDS.has(w))) {
      jargonSet.add(w);
    }
  }
  const jargonToSimplify = [...jargonSet].slice(0, 5);

  // Reference coverage if linked to a flashcard or answer
  const refTerms = input.referenceAnswer ? extractKeyTerms(input.referenceAnswer) : [];
  const explanationWordSet = new Set(words);
  const matchedTerms = refTerms.filter((t) => explanationWordSet.has(t));
  const missingTerms = refTerms.filter((t) => !explanationWordSet.has(t));
  const coverageRatio = refTerms.length > 0 ? matchedTerms.length / refTerms.length : null;

  // Score calculation (0..100)
  let score = 42;
  if (wordCount >= 20) score += 12;
  if (wordCount >= 45) score += 8;
  if (wordCount >= 180) score -= 4; // overly long wall of text
  if (avgSentenceLen >= 7 && avgSentenceLen <= 22) score += 10;
  else if (avgSentenceLen > 28) score -= 6;
  if (hasAnalogy) score += 12;
  if (hasCauseWhy) score += 10;
  score -= Math.min(14, jargonToSimplify.length * 4);

  if (coverageRatio !== null) {
    // Blend heuristic clarity (55%) with reference concept coverage (45%)
    score = Math.round(score * 0.55 + Math.round(coverageRatio * 100) * 0.45);
  }

  score = Math.max(15, Math.min(98, Math.round(score)));

  const strengths: string[] = [];
  const gaps: string[] = [];

  if (hasAnalogy) {
    strengths.push(
      tl
        ? 'Maganda ang paggamit mo ng halimbawa o analogy — mas madaling ma-visualize.'
        : 'Great use of an analogy or concrete example to make the idea tangible.',
    );
  } else {
    gaps.push(
      tl
        ? 'Magdagdag ng isang simpleng halimbawa ("Parang..." o "Halimbawa...") para mas tumatak.'
        : 'Add one concrete analogy ("Think of it like...") to anchor the idea in everyday life.',
    );
  }

  if (hasCauseWhy) {
    strengths.push(
      tl
        ? 'Malinaw mong naipaliwanag ang "bakit" o cause-and-effect ng konsepto.'
        : 'You connected the "why" (cause and effect) instead of only stating a definition.',
    );
  } else {
    gaps.push(
      tl
        ? 'Ipaliwanag kung bakit ito mahalaga o paano ito gumagana ("dahil..." / "kaya...").'
        : 'Explain why it works or why it matters ("because..." / "which means...") rather than only what it is.',
    );
  }

  if (avgSentenceLen <= 22 && wordCount >= 18) {
    strengths.push(
      tl
        ? 'Maikli at malinaw ang mga pangungusap — madaling sundan kahit ng baguhan.'
        : 'Crisp, digestible sentence length — easy for a beginner to follow.',
    );
  } else if (wordCount < 18) {
    gaps.push(
      tl
        ? 'Medyo maikli pa ang paliwanag mo; subukang dagdagan ng 2–3 pangungusap sa sarili mong salita.'
        : 'Your explanation is quite brief — expand it by 2–3 sentences to test whether you truly know the steps.',
    );
  } else if (avgSentenceLen > 24) {
    gaps.push(
      tl
        ? 'Hatiin ang mahahabang pangungusap sa mas maiikli para mas malinaw ituro.'
        : 'Break long sentences into shorter ones so each step stands on its own.',
    );
  }

  if (jargonToSimplify.length > 0) {
    gaps.push(
      tl
        ? `May mabibigat na salita (${jargonToSimplify.slice(0, 3).join(', ')}) — subukang palitan ng mas simpleng paliwanag.`
        : `Replace or unpack heavy terms (${jargonToSimplify.slice(0, 3).join(', ')}) in plain language.`,
    );
  }

  if (missingTerms.length > 0) {
    gaps.unshift(
      tl
        ? `May ilang key idea mula sa reference na puwede pang idagdag: ${missingTerms.slice(0, 4).join(', ')}.`
        : `Key ideas from the reference answer not yet mentioned: ${missingTerms.slice(0, 4).join(', ')}.`,
    );
  } else if (refTerms.length > 0) {
    strengths.unshift(
      tl
        ? 'Nasakop mo ang lahat ng mahahalagang key ideas mula sa reference card!'
        : 'You covered all the key concepts from the reference answer!',
    );
  }

  if (strengths.length === 0) {
    strengths.push(
      tl
        ? 'Magandang simula ang pagsusulat nito sa sarili mong salita — i-refine lang ang mga puwang sa ibaba.'
        : 'Strong start putting the concept into your own words — refine the gaps below and try a second pass.',
    );
  }

  const verdict =
    score >= 82
      ? tl
        ? 'Malinaw na malinaw! Handa ka nang ituro ito kahit kanino.'
        : 'Crystal clear! You understand this well enough to teach it.'
      : score >= 60
        ? tl
          ? 'Magandang pundasyon — isang simplify pass pa para mas tumatak.'
          : 'Solid foundation — one more simplification pass will make it stick.'
        : tl
          ? 'May nakita tayong gaps — i-simplify pa at magdagdag ng halimbawa.'
          : 'Gaps spotted — simplify the core idea and add a real-world example.';

  const simplifiedVersion = input.referenceAnswer
    ? `${input.topic}: ${input.referenceAnswer}`
    : tl
      ? `**Tip sa susunod na pass:** Magsimula sa isang pangungusap na sagot sa *"Ano ang ${input.topic}?"*, dugtungan ng *"Parang..."* (analogy), at tapusin sa *"Kaya ito mahalaga dahil..."*.`
      : `**Template for your next pass:** Start with one plain sentence answering *"What is ${input.topic}?"*, follow with *"Think of it like..."* (an analogy), and end with *"This matters because..."*.`;

  const suggestedCards: FeynmanSuggestedCard[] = [
    {
      front: `Explain **${input.topic}** in simple terms (Feynman check).`,
      back: explanation.length <= 600 ? explanation : `${explanation.slice(0, 597)}...`,
      tags: ['feynman'],
    },
  ];

  if (missingTerms.length > 0 && input.referenceAnswer) {
    suggestedCards.push({
      front: `What key idea connects **${missingTerms[0]}** to **${input.topic}**?`,
      back: input.referenceAnswer,
      tags: ['feynman', 'gap'],
    });
  }

  return {
    score,
    verdict,
    strengths: strengths.slice(0, 4),
    gaps: gaps.slice(0, 4),
    jargonToSimplify,
    simplifiedVersion,
    suggestedCards,
    provider: 'local',
  };
}
