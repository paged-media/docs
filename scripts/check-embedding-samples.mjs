#!/usr/bin/env node
/**
 * check:samples — the TypeScript samples of the embedding pages, type-checked
 * against the published types of `@paged-media/editor`, so a sample cannot
 * outlive the API it shows.
 *
 * Every ```ts block of content/docs/paged/embedding and of the page on filling
 * a template becomes a module of its own; MODULES below holds the names a sample
 * may use of its reader's page. The types come from the source
 * pull (`editor-types` in sources.pin); PAGED_DIR=<checkout of paged-media/paged>
 * reads a working copy instead.
 *
 *   pnpm generate:docs && pnpm check:samples
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '.generated', 'samples');
const PULLED = join(ROOT, '.generated', 'sources', 'editor-types');
const PAGED = process.env.PAGED_DIR;
const TSC = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const TYPES = PAGED
  ? {
      'types.ts': join(PAGED, 'apps/editor/packages/editor/src/types.ts'),
      'wire.d.ts': join(PAGED, 'platform/extensions/packages/plugin-api/src/wire.d.ts'),
    }
  : { 'types.ts': join(PULLED, 'types.ts'), 'wire.d.ts': join(PULLED, 'wire.d.ts') };

/** What a sample stands on: the names it may use of its reader's page, and the
 *  package's functions as it declares them (packages/editor/src/index.ts). */
const MODULES = {
  'page.d.ts': `// The names a sample on the embedding pages may use without saying where they
// come from: the reader's own page and shop (check-embedding-samples.mjs).

declare const templateBytes: Uint8Array;
declare const element: HTMLElement;
declare const iframe: HTMLIFrameElement;
declare const config: import('@paged-media/editor').EditorConfig;
declare const editor: import('@paged-media/editor').EditorHandle;
declare const features: import('@paged-media/editor').FeatureStore;

declare function upload(name: string, bytes: Uint8Array): Promise<void>;
/** Places an order in the reader's shop and answers its number. */
declare function placeOrder(order: Record<string, unknown>): Promise<string>;
declare function renderSummary(fields: readonly unknown[]): void;
declare function showProblems(problems: readonly unknown[]): void;
declare function rerenderHostUi(): void;
declare function pageCount(state: unknown): number;

/** A plugin's host (the page on languages). */
declare const host: {
  strings: {
    define<T extends Record<string, string>>(words: T): T;
    translate(locale: string, words: Record<string, string>): void;
    t(key: string, params?: Record<string, unknown>): string;
  };
};

declare module '*.css';
`,
  'editor.ts': `// \`@paged-media/editor\` for the samples: its types, and its functions as the
// package declares them (apps/editor/packages/editor/src/index.ts).
import type { EditorConfig, EditorError, EditorHandle, MountedEditor, MountOptions } from './types';

export type * from './types';

export declare function createEditor(element: HTMLElement, config?: EditorConfig): Promise<EditorHandle>;
export declare function mountEditor(element: HTMLElement, options?: MountOptions): Promise<MountedEditor>;
export declare function isEditorError(value: unknown): value is EditorError;
`,
  'iframe.ts': `// \`@paged-media/editor/iframe\` for the samples.
import type { ConnectConfig, RemoteEditorHandle } from './types';

export type * from './types';

export declare function connectEditor(iframe: HTMLIFrameElement, config?: ConnectConfig): Promise<RemoteEditorHandle>;
`,
};

for (const from of Object.values(TYPES))
  if (!existsSync(from)) {
    console.error(`check:samples: ${relative(ROOT, from)} is missing. Run pnpm generate:docs, or set PAGED_DIR.`);
    process.exit(1);
  }

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const [name, from] of Object.entries(TYPES)) copyFileSync(from, join(OUT, name));
for (const [name, source] of Object.entries(MODULES)) writeFileSync(join(OUT, name), source);

const DOCS = join(ROOT, 'content/docs/paged');
const pages = [
  ...readdirSync(join(DOCS, 'embedding'))
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => join(DOCS, 'embedding', f)),
  join(DOCS, 'templates/filling.mdx'),
];
const names = new Map();
for (const page of pages) {
  const lines = readFileSync(page, 'utf8').split('\n');
  let open = null;
  lines.forEach((line, i) => {
    const fence = /^\s*```(\w*)/.exec(line);
    if (!fence) return open?.body.push(line);
    if (!open) return void (open = { lang: fence[1], line: i + 1, body: [] });
    if (open.lang === 'ts') {
      const name = `${relative(DOCS, page).replace(/\W+/g, '-').replace(/-mdx$/, '')}-${open.line}.ts`;
      names.set(name, `${relative(ROOT, page)}:${open.line}`);
      writeFileSync(join(OUT, name), `${open.body.join('\n')}\nexport {};\n`);
    }
    open = null;
  });
}
if (names.size < 8) {
  console.error(`check:samples: only ${names.size} samples found, expected 8 or more`);
  process.exit(1);
}
writeFileSync(
  join(OUT, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      target: 'esnext',
      module: 'esnext',
      moduleResolution: 'bundler',
      lib: ['esnext', 'dom', 'dom.iterable'],
      types: [],
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      allowImportingTsExtensions: true,
      paths: {
        '@paged-media/editor': ['./editor.ts'],
        '@paged-media/editor/iframe': ['./iframe.ts'],
        '@paged-media/paged': ['./wire.d.ts'],
      },
    },
    include: ['*.ts'],
  }),
);
try {
  execFileSync(process.execPath, [TSC, '-p', OUT, '--pretty', 'false'], { cwd: OUT, encoding: 'utf8' });
} catch (error) {
  const said = String(error.stdout || error.message).replace(
    /^([\w-]+\.ts)\((\d+),/gm,
    (all, name, line) => (names.has(name) ? `${names.get(name)} (line ${line} of the sample, column ` : all),
  );
  console.error(said);
  process.exit(1);
}
console.log(`check:samples: ${names.size} samples fit the editor's types`);
