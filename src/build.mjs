// Složí celou hru do jediného souboru ../index.html.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const RANGES = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212',
  'latin-ext': 'U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0',
};
const fonts = [[500, 'normal'], [500, 'italic'], [700, 'normal']].flatMap(([w, s]) =>
  Object.entries(RANGES).map(([set, range]) => {
    const data = readFileSync(new URL(`node_modules/@fontsource/barlow-condensed/files/barlow-condensed-${set}-${w}-${s}.woff2`, import.meta.url)).toString('base64');
    return `@font-face{font-family:"Barlow Condensed";font-weight:${w};font-style:${s};font-display:swap;src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range}}`;
  }),
).join('\n');

const out = await build({
  entryPoints: [new URL('main.js', import.meta.url).pathname],
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2022', legalComments: 'inline',
});
const js = out.outputFiles[0].text.replaceAll('</script', '<\\/script');
const parts = { FONTS: fonts, CSS: read('style.css'), JS: js };
const html = read('template.html').replace(/\/\*(FONTS|CSS|JS)\*\//g, (_, k) => parts[k]);
writeFileSync(new URL('../index.html', import.meta.url), html);
console.log(`index.html: ${Math.round(html.length / 1024)} kB`);
