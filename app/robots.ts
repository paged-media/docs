import type { MetadataRoute } from 'next';
import { site } from '@/lib/site';

// Emit a static robots.txt into the export (output: 'export').
export const dynamic = 'force-static';

// Crawling is allowed site-wide; every page is indexable (lib/metadata.ts).
// AI answer-engine crawlers are named (GEO): the `*` line already covers them,
// but naming them documents intent. They share ONE group with `*`, because a
// crawler obeys only the most specific group that names it: a rule added here
// reaches every crawler. To restrict one of them later, move it into a group
// of its own. Nothing is disallowed. paged.media's robots.txt follows the
// same policy.
const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
  'DuckAssistBot',
  'meta-externalagent',
  'MistralAI-User',
  'Amazonbot',
];

// No `Host:` line: it was a Yandex-only directive (retired there in 2018) that
// other crawlers ignore; the canonical tags and the pages.dev noindex header
// (public/_headers) already name the one host that ranks.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: ['*', ...AI_CRAWLERS], allow: '/' }],
    sitemap: `${site.origin}/sitemap.xml`,
  };
}
