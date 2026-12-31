// Script d'appel repris de la première version.
// Modèle générique. Le script réel du client arrive avec le fichier de données, jamais dans le code.
export const SCRIPT = [
["1. Prise de contact","Bonjour [Prénom], comment vas-tu ?\n\nQu'est-ce que tu retiens de ton échange avec [Marie/Sabrina] ?"],
["2. Situation","Comment les choses ont-elles évolué de ton côté depuis ?"],
["3. Frein","Qu'est-ce qui te retient sur [problématique identifiée] ?"]];
let custom = [];
export const setScript = s => { custom = s || []; };
export function fillScript(p){
  const closer = p?.source.closer || '[Marie/Sabrina]';
  const first = p && !/identité|confirmer/i.test(p.source.name) ? p.source.name.split(/\s+/)[0] : '[Prénom]';
  const brake = p?.suivi && p.strategy?.brakeLabel ? p.strategy.brakeLabel : '[problématique identifiée]';
  return (custom.length ? custom : SCRIPT).map(([t,b]) => [t, b.replaceAll('[Marie/Sabrina]', closer).replaceAll('[Prénom]', first.charAt(0).toUpperCase()+first.slice(1).toLowerCase()).replaceAll('[problématique identifiée]', brake)]);
}
