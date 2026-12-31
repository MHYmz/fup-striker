// Bloque le déploiement si un fichier suivi ressemble à des données personnelles.
import {execSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const files = execSync('git ls-files', {encoding:'utf8'}).split('\n').filter(Boolean);
const bad = [];
for (const f of files){
  if (/\.(pdf|csv|xlsx?)$/i.test(f) || (/\.json$/i.test(f) && f !== 'package.json')) bad.push(`${f} : type de fichier interdit`);
  if (/\.(png|woff2)$/.test(f)) continue;
  const t = readFileSync(f, 'utf8');
  for (const m of t.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) || []) if (!/@(example\.com|exemple\.fr)$/i.test(m)) bad.push(`${f} : adresse email`);
  for (const m of t.match(/(\+33|\b0)[ .]?[1-9]([ .]?\d\d){4}\b/g) || []) if (!/^(\+33 6|06)( 00){4}$/.test(m)) bad.push(`${f} : numéro de téléphone`);
  if (/fathom\.video\/calls\/\d/.test(t)) bad.push(`${f} : lien d'appel`);
}
if (bad.length){ console.error([...new Set(bad)].join('\n')); process.exit(1); }
console.log(`Confidentialité : ${files.length} fichiers vérifiés, rien à signaler.`);
