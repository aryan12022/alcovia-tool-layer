import {ToolError} from '../errors';
import {projectFaq} from '../projection';
import {ToolDefinition} from '../types';

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'is',
  'are',
  'am',
  'was',
  'were',
  'be',
  'to',
  'of',
  'for',
  'in',
  'on',
  'at',
  'by',
  'with',
  'from',
  'and',
  'or',
  'how',
  'what',
  'when',
  'where',
  'who',
  'which',
  'can',
  'could',
  'do',
  'does',
  'did',
  'i',
  'my',
  'me',
  'we',
  'you',
  'your',
  'there',
  'it',
  'if',
  'about',
  'long',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 1 && !STOP_WORDS.has(t));
}

export const searchFaqsTool: ToolDefinition = {
  name: 'search_faqs',
  description:
    'Search Alcovia program FAQs for policy and general questions. ' +
    'Automatically returns only the latest policy when older versions exist, and hides internal coach-only policies from teens and parents. ' +
    'If results is empty, do not guess—tell the user that the FAQ does not cover this.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['query'],
    properties: {
      query: {
        type: 'string',
        description: 'Natural-language search query (non-empty).',
      },
    },
  },
  handler(args, ctx) {
    const rawQuery = typeof args.query === 'string' ? args.query.trim() : '';
    if (!rawQuery) {
      throw new ToolError('invalid_request', 'query must be a non-empty string.');
    }

    const queryLower = rawQuery.toLowerCase();
    const queryTokens = tokenize(rawQuery);
    const fallbackTokens =
      queryTokens.length > 0
        ? queryTokens
        : queryLower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

    const visibleFaqs = ctx.store.faqs.filter(
      f => ctx.caller.role === 'coach' || f.audience !== 'internal',
    );

    const scored: Array<{faq: (typeof visibleFaqs)[number]; score: number}> =
      [];

    for (const faq of visibleFaqs) {
      const qLower = faq.question.toLowerCase();
      const aLower = faq.answer.toLowerCase();
      const cLower = faq.category.toLowerCase();

      let score = 0;
      if (qLower.includes(queryLower)) score += 10;
      if (aLower.includes(queryLower)) score += 6;

      const qWords = tokenize(faq.question);
      const aWords = tokenize(faq.answer);

      for (const token of fallbackTokens) {
        const stem = token.length >= 4 ? token.slice(0, 4) : token;
        if (qWords.some(w => w === token)) {
          score += 3;
        } else if (qWords.some(w => w.startsWith(stem) || token.startsWith(w))) {
          score += 1.5;
        }

        if (aWords.some(w => w === token)) {
          score += 1.5;
        } else if (aWords.some(w => w.startsWith(stem))) {
          score += 0.75;
        }

        if (cLower.includes(token)) {
          score += 1;
        }
      }

      if (score >= 1.5) {
        scored.push({faq, score});
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.faq.updated_at.localeCompare(a.faq.updated_at);
    });

    return {
      results: scored.map(item => projectFaq(item.faq)),
    };
  },
};
