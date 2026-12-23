/**
 * Preloads the font files that paint the first screen (audit P3). Vite serves
 * the woff2 files of `src/assets/fonts` under hashed names, so a static
 * `<link rel="preload">` in index.html cannot name them: on `vite build` this
 * plugin reads the emitted bundle and injects one preload per listed font,
 * with `crossorigin` as font fetches require (without it the browser fetches
 * the file a second time). The dev server is left alone — there the fonts
 * keep their source path and nothing is measured on first paint.
 */
import type { Plugin, Rollup } from 'vite';

export function fontPreload(fonts: readonly string[]): Plugin {
  let base = '/';
  return {
    name: 'ludobox:font-preload',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        if (!bundle) return [];
        return fonts.map((font) => ({
          tag: 'link',
          attrs: {
            rel: 'preload',
            as: 'font',
            type: 'font/woff2',
            crossorigin: true,
            href: base + emittedFileName(bundle, font),
          },
          injectTo: 'head' as const,
        }));
      },
    },
  };
}

/** The hashed output path of the asset Vite emitted for a source font file. */
function emittedFileName(bundle: Rollup.OutputBundle, font: string): string {
  for (const output of Object.values(bundle)) {
    if (output.type !== 'asset') continue;
    const sources = [...output.names, ...output.originalFileNames];
    if (sources.some((s) => s === font || s.endsWith(`/${font}`))) {
      return output.fileName;
    }
  }
  throw new Error(
    `[font-preload] « ${font} » n'a pas été émis dans le bundle : vérifier son nom dans src/assets/fonts et sa référence dans fonts.css.`,
  );
}
