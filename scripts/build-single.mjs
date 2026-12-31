// Produit dist/FUP_STRIKER.html : un seul fichier utilisable sans serveur.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const order = ['model','data','store','demo','script','ui','views/lists','views/fiche','views/other','app'];
const js = order.map(n => readFileSync(`js/${n}.js`, 'utf8').replace(/^import .*$/gm, '').replace(/^export \{[^}]*\};?.*$/gm, '').replace(/^export /gm, '')).join('\n');
const code = `(() => {\n'use strict';\n${js}\n})();`;
const css = readFileSync('css/styles.css', 'utf8');
const hash = s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const html = readFileSync('index.html', 'utf8')
  .replace("script-src 'self'; style-src 'self'", () => `script-src ${hash(code)}; style-src ${hash(css)}`)
  .replace('<link rel="stylesheet" href="css/styles.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="js/app.js"></script>', () => `<script>${code}</script>`);
// Option : node scripts/build-single.mjs donnees.json sortie.html (fichier confidentiel, hors dépôt).
const [data, out = 'dist/FUP_STRIKER.html'] = process.argv.slice(2);
const seed = data ? `<script type="application/json" id="seed">${readFileSync(data, 'utf8').replace(/</g, '\\u003c')}</script>` : '';
mkdirSync('dist', {recursive:true});
writeFileSync(out, html.replace('<script>', () => `${seed}<script>`));
