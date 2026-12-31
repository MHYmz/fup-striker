import {RESOURCE_TYPES, PROBLEMS, todayISO, isLate, spreadPlan, fmtDate} from '../model.js';
import {h, head, options} from '../ui.js';
import {findDuplicates, safeUrl, matchExclusion} from '../data.js';
import {scriptBlock, stamp} from './fiche.js';

export const scriptPage = () => head('Mon script', 'Mehmet, Directeur du Succès Client · HYGILAS Academy') + `<p><button class="btn primary" data-act="copy">Copier</button></p>${scriptBlock()}`;

export function resources(db){
  const groups = PROBLEMS.map(c => [c, db.resources.filter(r => r.problem === c)]).filter(([,r]) => r.length);
  return head('Ressources', 'Uniquement des contenus réels, ajoutés par toi') +
  `<form id="resForm" class="box fields"><label>Titre<input name="title" required></label><label>Type<select name="type">${options(RESOURCE_TYPES)}</select></label><label>Problématique<select name="problem">${options(PROBLEMS)}</select></label><label>Lien (https)<input name="url" type="url"></label><label class="span">Texte<textarea name="text" rows="3"></textarea></label><button class="btn primary">Ajouter</button></form>
  ${groups.map(([c,rs]) => `<section class="box"><h3>${h(c)}</h3>${rs.map(r => `<div class="note"><small>${h(r.type)}</small><p><b>${h(r.title)}</b></p><p>${h(r.text)}</p>${safeUrl(r.url)?`<a href="${h(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">Ouvrir</a> `:''}<button class="btn" data-delres="${h(r.id)}">Supprimer</button></div>`).join('')}</section>`).join('') || '<p class="empty">Bibliothèque vide.</p>'}`;
}

export function journal(db){
  const name = new Map(db.prospects.map(p => [p.id, p.source.name]));
  return head('Journal', 'Mes actions enregistrées') + `<section class="box">${[...db.activity].sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,300).map(a=>`<p class="log"><small>${h(stamp(a.at))}</small> <a href="#fiche/${encodeURIComponent(a.prospectId)}">${h(name.get(a.prospectId)||a.prospectId)}</a> · <b>${h(a.type)}</b> ${h(a.comment)}</p>`).join('') || '<p class="empty">Aucune action enregistrée.</p>'}</section>`;
}

export function settings(db, spread){
  const name = new Map(db.prospects.map(p => [p.id, p.source.name])), dups = findDuplicates(db.prospects);
  const amb = db.prospects.filter(p => matchExclusion(p, db.exclusions) === 'ambigu');
  const preview = spreadPlan(db.prospects, {...spread, holidays:['01-01']});
  const tile = (title, text, action, label = 'Ouvrir') => `<section class="box tile"><h3>${title}</h3><p>${text}</p>${action.startsWith('#')?`<a class="btn" href="${action}">${label}</a>`:`<button class="btn" data-act="${action}">${label}</button>`}</section>`;
  return head('Réglages', `${db.prospects.length} fiches · ${db.notes.length} notes`) +
  `<p class="notice">Tes données restent dans ce navigateur, sur cet appareil : ni synchronisation, ni chiffrement, ni mot de passe. Sauvegarde après chaque session. ${db.exportedAt?`Dernière sauvegarde : ${fmtDate(db.exportedAt)}.`:'Aucune sauvegarde encore.'}</p>
  <div class="cards">${tile('Sauvegarder','Télécharge une copie de tout ton suivi.','export','Sauvegarder')}${tile('Restaurer','Reprends ton suivi sur un autre appareil.','restore','Choisir un fichier')}${tile('Importer des prospects','Ajoute sans écraser ton travail.','import','Choisir un fichier')}
  ${tile('Mon script','Les étapes de l’appel.','#script')}${tile('Ressources','Vidéos, témoignages, réponses aux objections.','#ressources')}${tile('Journal','Toutes mes actions enregistrées.','#journal')}${tile('Exporter en tableau','Fichier pour Excel ou Google Sheets.','csv','Exporter')}</div>
  <section class="box"><h3>Étaler les relances en retard <em>${db.prospects.filter(p=>isLate(p)).length}</em></h3><p>Répartition sur les jours ouvrés, par priorité. Les rendez-vous ne changent pas.</p><div class="fields"><label>À partir du<input type="date" data-spread="start" value="${h(spread.start)}" min="${todayISO()}"></label><label>Contacts par jour<input type="number" data-spread="perDay" min="1" max="50" value="${spread.perDay}"></label></div>${preview.length?`<p>Du ${fmtDate(spread.start)} au ${fmtDate(preview.map(x=>x.date).sort().at(-1))}.</p><button class="btn primary" data-act="spread">Appliquer ces ${preview.length} dates</button>`:'<p class="empty">Aucun retard.</p>'}</section>
  <section class="box"><h3>Contrôles</h3><p>Doublons possibles : ${dups.length}. Règles d’exclusion : ${db.exclusions.length}. Identités à vérifier : ${amb.length}.</p><ul>${dups.map(d=>`<li>${h(name.get(d.a))} / ${h(name.get(d.b))} : même ${d.kind}</li>`).join('')}${amb.map(p=>`<li>À vérifier : ${h(p.source.name)}</li>`).join('')}</ul></section>
  <section class="box"><h3>Réinitialiser</h3><p>Efface toutes les données de ce navigateur. Sauvegarde avant.</p><button class="btn danger" data-act="wipe">Tout effacer</button></section>`;
}
export function newProspect(){
  return head('Nouveau prospect', 'Créer une fiche') + `<form id="newForm" class="box narrow"><label>Nom<input name="name" required></label><label>Téléphone<input name="phone" type="tel"></label><label>Email<input name="email" type="email"></label><label>Ce qu’il t’a dit<textarea name="note" rows="4"></textarea></label><button class="btn primary">Créer la fiche</button></form>`;
}
