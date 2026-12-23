import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type {
  IndexHtmlTransformContext,
  Plugin,
  ResolvedConfig,
  Rollup,
} from 'vite';
import { fontPreload } from './fontPreload';

/** A woff2 emitted by Vite's CSS plugin, as Rollup 4 describes it. */
function fontAsset(fileName: string, name: string): Rollup.OutputAsset {
  return {
    type: 'asset',
    fileName,
    name,
    names: [name],
    originalFileName: `src/assets/fonts/${name}`,
    originalFileNames: [`src/assets/fonts/${name}`],
    source: '',
    needsCodeReference: false,
  };
}

const bundle = {
  'assets/index-B3kq9x.js': {
    type: 'chunk',
    fileName: 'assets/index-B3kq9x.js',
  },
  'assets/baloo2-latin-Cq3xZ9.woff2': fontAsset(
    'assets/baloo2-latin-Cq3xZ9.woff2',
    'baloo2-latin.woff2',
  ),
  'assets/baloo2-latin-ext-Kd2pQ1.woff2': fontAsset(
    'assets/baloo2-latin-ext-Kd2pQ1.woff2',
    'baloo2-latin-ext.woff2',
  ),
  'assets/hanken-latin-Zt8rW4.woff2': fontAsset(
    'assets/hanken-latin-Zt8rW4.woff2',
    'hanken-latin.woff2',
  ),
} as unknown as Rollup.OutputBundle;

/** Runs the plugin the way Vite does on `vite build`: config, then index.html. */
function transform(plugin: Plugin, base = '/') {
  (plugin.configResolved as (config: ResolvedConfig) => void)({
    base,
  } as ResolvedConfig);
  const hook = plugin.transformIndexHtml as {
    handler: (html: string, ctx: IndexHtmlTransformContext) => unknown;
  };
  return hook.handler('<!doctype html><html></html>', {
    path: '/index.html',
    filename: 'index.html',
    bundle,
  } as IndexHtmlTransformContext);
}

describe('fontPreload (plugin Vite)', () => {
  it('only runs on build: the dev server serves fonts from their source path', () => {
    expect(fontPreload([]).apply).toBe('build');
  });

  it('emits one crossorigin font preload per listed font, at its hashed build URL', () => {
    expect(
      transform(fontPreload(['baloo2-latin.woff2', 'hanken-latin.woff2'])),
    ).toEqual([
      {
        tag: 'link',
        attrs: {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          crossorigin: true,
          href: '/assets/baloo2-latin-Cq3xZ9.woff2',
        },
        injectTo: 'head',
      },
      {
        tag: 'link',
        attrs: {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          crossorigin: true,
          href: '/assets/hanken-latin-Zt8rW4.woff2',
        },
        injectTo: 'head',
      },
    ]);
  });

  it('leaves the unlisted subsets alone (latin-ext is not preloaded)', () => {
    const tags = transform(fontPreload(['baloo2-latin.woff2'])) as {
      attrs: { href: string };
    }[];
    expect(tags.map((t) => t.attrs.href)).toEqual([
      '/assets/baloo2-latin-Cq3xZ9.woff2',
    ]);
  });

  it('prefixes the URL with the configured base', () => {
    const tags = transform(fontPreload(['hanken-latin.woff2']), '/app/') as {
      attrs: { href: string };
    }[];
    expect(tags[0].attrs.href).toBe('/app/assets/hanken-latin-Zt8rW4.woff2');
  });

  it('fails the build loudly when a listed font was not emitted', () => {
    expect(() => transform(fontPreload(['baloo3-latin.woff2']))).toThrow(
      /baloo3-latin\.woff2/,
    );
  });

  it('is wired in vite.config.ts for the two latin subsets (the first paint)', () => {
    const config = readFileSync(
      join(import.meta.dirname, '..', 'vite.config.ts'),
      'utf8',
    );
    const call = /fontPreload\(\[([^\]]*)\]\)/.exec(config);
    expect(call, 'fontPreload([...]) absent de vite.config.ts').not.toBeNull();
    expect(call![1]).toMatch(/'baloo2-latin\.woff2'/);
    expect(call![1]).toMatch(/'hanken-latin\.woff2'/);
    expect(call![1]).not.toMatch(/latin-ext/);
  });
});
