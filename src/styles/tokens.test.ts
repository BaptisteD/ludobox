import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the token system (DESIGN.md "No raw values outside tokens.css"):
 * type sizes scale with the user's text-size preference (rem), stylesheets
 * never hardcode a font size or weight, and the browser chrome color matches
 * the coral token everywhere it is declared.
 */
const stylesDir = resolve(import.meta.dirname ?? __dirname);
const srcDir = resolve(stylesDir, '..');
const rootDir = resolve(srcDir, '..');
const tokens = readFileSync(join(stylesDir, 'tokens.css'), 'utf8');

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      // The dev-only UI gallery is not part of the product surface.
      return entry.name === 'gallery' ? [] : cssFiles(path);
    }
    return entry.name.endsWith('.css') ? [path] : [];
  });
}

const stylesheets = cssFiles(srcDir).filter(
  (f) => !f.endsWith('tokens.css') && !f.endsWith('fonts.css'),
);

function offenders(pattern: RegExp): string[] {
  return stylesheets
    .filter((f) => pattern.test(readFileSync(f, 'utf8')))
    .map((f) => f.slice(srcDir.length + 1));
}

describe('tokens · type scale follows the user text-size preference', () => {
  it('every --type-*-size token is expressed in rem', () => {
    const sizes = [...tokens.matchAll(/--type-[a-z-]+-size:\s*([^;]+);/g)];
    expect(sizes.length).toBeGreaterThan(5);
    for (const [, value] of sizes) expect(value.trim()).toMatch(/rem$/);
  });

  it('no stylesheet hardcodes a px font-size', () => {
    expect(offenders(/font-size:\s*[\d.]+px/)).toEqual([]);
  });

  it('no stylesheet hardcodes a numeric font-weight', () => {
    expect(offenders(/font-weight:\s*\d/)).toEqual([]);
  });
});

describe('tokens · browser chrome color', () => {
  const coral = /--coral:\s*(#[0-9a-fA-F]{6})/.exec(tokens)![1].toLowerCase();

  it('index.html theme-color is the coral token', () => {
    const html = readFileSync(join(rootDir, 'index.html'), 'utf8');
    const meta = /name="theme-color"\s+content="(#[0-9a-fA-F]{6})"/.exec(html);
    expect(meta?.[1].toLowerCase()).toBe(coral);
  });

  it('the PWA manifest theme_color is the coral token', () => {
    const vite = readFileSync(join(rootDir, 'vite.config.ts'), 'utf8');
    const manifest = /theme_color:\s*'(#[0-9a-fA-F]{6})'/.exec(vite);
    expect(manifest?.[1].toLowerCase()).toBe(coral);
  });
});

describe('tokens · date tile (HistoryRow)', () => {
  const rem = (name: string) => {
    const match = new RegExp(`${name}:\\s*([\\d.]+)rem;`).exec(tokens);
    expect(match, `${name} doit être un token en rem`).not.toBeNull();
    return Number(match![1]);
  };

  it('the month label is at least 10px equivalent (0.625rem), never 9px', () => {
    // Audit P3: 9px uppercase was the smallest text in a product read "in low
    // evening light"; DESIGN.md lifts it to 10px.
    expect(rem('--type-date-month-size')).toBeGreaterThanOrEqual(0.625);
  });
});
