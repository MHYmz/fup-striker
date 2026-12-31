import {RESOURCE_TYPES, PROBLEMS, todayISO, addDays, isLate, spreadPlan, fmtDate} from '../model.js';
import {h, head, options} from '../ui.js';
import {findDuplicates, safeUrl, matchExclusion} from '../data.js';
import {scriptBlock} from './fiche.js';

export const scriptPage = () => head('Script d’appel', 'Mehmet, Directeur du Succès Client · HYGILAS Academy', '<button class="btn" data-act="copy">Copier</button>') + `<section class="card">${scriptBlock()}</section>`;

export function resources(db){
  const groups = PROBLEMS.map(c => [c, db.resources.filter(r => r.problem === c)]).filter(([,r]) => r.length);
  return head('Ressources commerciales', 'Uniquement des contenus réels, ajoutés par toi.') +
  `<form id="resForm" class="card grid"><label>Titre<input name="title" required></label><label>Type<select name="type">${options(RESOURCE_TYPES)}</select></label><label>Problématique<select name="problem">${options(PROBLEMS)}</select></label><label>Lien (https)<input name="url" type="url"></label><label class="full">Texte ou description<textarea name="text" rows="3"></textarea></label><button class="btn primary">Ajouter</button></form>
  ${groups.map(([c,rs]) => `<section class="card"><h2>${h(c)}</h2>${rs.map(r => `<div class="note"><small>${h(r.type)}</small><p><b>${h(r.title)}</b></p><p>${h(r.text)}</p>${safeUrl(r.url)?`<a href="${h(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">Ouvrir</a> `:''}<button class="link" data-delres="${h(r.id)}">Supprimer</button></div>`).join('')}</section>`).join('') || '<p class="empty">Bibliothèque vide.</p>'}`;
}

export function dataPage(db, spread){
  const dups = findDuplicates(db.prospects), name = new Map(db.prospects.map(p=>[p.id,p.source.name]));
  const amb = db.prospects.filter(p => matchExclusion(p, db.exclusions) === 'ambigu');
  const late = db.prospects.filter(p => isLate(p)).length;
  const preview = spreadPlan(db.prospects, {...spread, holidays:['01-01']});
  return head('Données et sauvegardes', `${db.prospects.length} fiches · ${db.notes.length} notes · ${db.activity.length} actions`) +
  `<p class="alert">Les données restent dans ce navigateur, sur cet appareil. Pas de synchronisation, pas de chiffrement, pas de mot de passe. Exporte une sauvegarde après chaque session.${db.exportedAt?` Dernière sauvegarde : ${fmtDate(db.exportedAt)}.`:' Aucune sauvegarde encore.'}</p>
  <section class="card"><h2>Importer</h2><p>JSON enrichi, JSON du Google Sheet, CSV ou sauvegarde. Un aperçu est affiché avant toute modification.</p><div class="row"><button class="btn primary" data-act="import">Fusionner un fichier</button><button class="btn" data-act="restore">Restaurer une sauvegarde (remplace tout)</button></div></section>
  <section class="card"><h2>Exporter</h2><div class="row"><button class="btn primary" data-act="export">Sauvegarde complète (JSON)</button><button class="btn" data-act="csv">Prospects (CSV)</button></div></section>
  <section class="card"><h2>Étaler les relances en retard</h2><p>${late} fiche(s). Dates recommandées, sur les jours ouvrés, par priorité. Les rendez-vous ne changent pas.</p><div class="grid"><label>À partir du<input type="date" data-spread="start" value="${h(spread.start)}" min="${addDays(todayISO(),0)}"></label><label>Contacts par jour<input type="number" data-spread="perDay" min="1" max="50" value="${spread.perDay}"></label></div>${preview.length?`<p>Du ${fmtDate(spread.start)} au ${fmtDate(preview.map(x=>x.date).sort().at(-1))}.</p><button class="btn primary" data-act="spread">Appliquer ces ${preview.length} dates</button>`:'<p class="empty">Aucun retard.</p>'}</section>
  <section class="card"><h2>Contrôles</h2><p><b>Doublons possibles :</b> ${dups.length}</p><ul>${dups.map(d=>`<li>${h(name.get(d.a))} (${h(d.a)}) / ${h(name.get(d.b))} (${h(d.b)}) : même ${d.kind}</li>`).join('')}</ul><p><b>Règles d’exclusion chargées :</b> ${db.exclusions.length}. <b>Identités à vérifier :</b> ${amb.length}</p><ul>${amb.map(p=>`<li>${h(p.source.name)}</li>`).join('')}</ul></section>
  <section class="card"><h2>Réinitialiser</h2><p>Efface toutes les données de ce navigateur. Sauvegarde avant.</p><button class="btn danger" data-act="wipe">Tout effacer</button></section>`;
}
