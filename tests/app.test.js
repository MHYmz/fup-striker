// Données fictives uniquement.
import test from 'node:test';
import assert from 'node:assert/strict';
import {stats, priority, spreadPlan, parseDate, groupOf, reasonOf, GROUPS, classifyBrake, workOrder} from '../js/model.js';
import {parseImport, parseCSV, toCSV, merge, matchExclusion, findDuplicates, emptyDb, intlPhone} from '../js/data.js';
import {migrate} from '../js/store.js';

const rec = (id, name, extra = {}) => ({id, name, temperature:'Chaud', priority:'P2', status:'À relancer', nextDate:'01/01/2030', ...extra});
const load = (...r) => parseImport({records:r});

test('dates : formats français et ISO, dates impossibles refusées', () => {
  assert.equal(parseDate('14/12/2026'), '2026-12-14');
  assert.equal(parseDate('31/02/2026'), '');
});
test('« Converti » devient « Closé »', () => assert.equal(load(rec('1','A B',{status:'Converti'})).prospects[0].suivi.status, 'Closé'));
test('ne plus contacter efface les échéances', () => {
  const p = load(rec('1','A B',{status:'Ne veut plus être contacté', appointment:'2030-01-01 10:00'})).prospects[0];
  assert.deepEqual([p.suivi.nextDate, p.suivi.appointment], ['', '']);
  assert.equal(spreadPlan([p], {start:'2031-01-02', perDay:5}, '2031-01-01').length, 0);
});
test('statuts : les anciens sont regroupés sans être réécrits', () => {
  const ps = load(rec('1','A B',{status:'À vérifier'}), rec('2','C D',{status:'Pas qualifié'}), rec('3','E F',{status:'Ne veut plus être contacté'})).prospects;
  assert.deepEqual(ps.map(p => groupOf(p).label), ['À relancer','Ne passera jamais','Ne passera jamais']);
  assert.equal(ps[0].suivi.status, 'À vérifier');
  for (const g of GROUPS) assert.ok(g.from.includes(g.set));
});
test('raisons : « Autre raison » avec texte, conservée à la sauvegarde', () => {
  const db = load(rec('1','A B',{status:'Pas closé', reason:'Autre raison', reasonText:'Déménagement'}));
  assert.equal(reasonOf(db.prospects[0]), 'Déménagement');
  assert.equal(migrate(parseImport(JSON.parse(JSON.stringify(db)))).prospects[0].suivi.reasonText, 'Déménagement');
  assert.deepEqual(stats(db.prospects).reasons, {'Déménagement':1});
});
test('« Ne passera jamais » n’est plus relancé, « Pas closé » peut l’être', () => {
  const ps = load(rec('1','A B',{status:'Ne passera jamais', nextDate:'01/01/2029'}), rec('2','C D',{status:'Pas closé', nextDate:'01/01/2029'})).prospects;
  assert.deepEqual(spreadPlan(ps, {start:'2030-01-07', perDay:5}, '2030-01-01').map(x => x.id), ['2']);
});
test('exclusions : contact ou nom complet exclut, nom de famille seul signale', () => {
  const ex = [{name:'Jean Martin', emails:['jm@exemple.fr']}];
  const [a,b,c,d] = load(rec('1','Jean Martin'), rec('2','Autre Nom',{email:'JM@exemple.fr'}), rec('3','Paul Martin'), rec('4','Jean Durand')).prospects;
  assert.deepEqual([a,b,c,d].map(p => matchExclusion(p, ex)), ['exclu','exclu','ambigu','']);
});
test('fusion : le suivi local est conservé, la source est complétée', () => {
  const local = load(rec('1','A B',{status:'En réflexion', comment:'ancien'}));
  const inc = load(rec('1','A B',{status:'À vérifier', comment:'nouveau', objection:'budget'}));
  const {db, report} = merge(local, inc);
  assert.equal(db.prospects[0].suivi.status, 'En réflexion');
  assert.equal(db.prospects[0].source.objection, 'budget');
  assert.equal(report.updated, 1);
  assert.equal(merge(local, inc, {overwrite:true}).db.prospects[0].suivi.status, 'À vérifier');
});
test('fusion : notes conservées sans doublon à la réimportation', () => {
  const a = load(rec('1','A B',{notes:'première'}));
  assert.equal(merge(a, a).db.notes.length, 1);
});
test('doublons détectés', () => assert.equal(findDuplicates(load(rec('1','Ana Bel'), rec('2','Bel Ana')).prospects).length, 1));
test('CSV : aller-retour et neutralisation des formules', () => {
  const db = load(rec('1','=HYPERLINK("x")',{phone:'+33 6 00 00 00 00'}));
  const csv = toCSV(db);
  assert.match(csv, /"'=HYPERLINK/);
  assert.equal(parseCSV(csv).records[0].phone, '+33 6 00 00 00 00');
});
test('sauvegarde JSON restaurée à l’identique', () => {
  const db = load(rec('1','A B',{notes:'n'}));
  assert.deepEqual(migrate(parseImport(JSON.parse(JSON.stringify(db)))).prospects, db.prospects);
});
test('migration de la version 1 et refus d’une version future', () => {
  assert.equal(migrate({version:1, records:[rec('1','A B')]}).schema, 2);
  assert.throws(() => migrate({schema:99}));
  assert.equal(migrate(null).prospects.length, emptyDb().prospects.length);
});
test('statistiques, priorité et ordre de travail', () => {
  const [a,b] = load(rec('1','A B',{status:'Closé', amount:'1 500 €'}), rec('2','C D',{appointment:'2030-01-02 10:00'})).prospects;
  const s = stats([a,b], '2030-01-01');
  assert.deepEqual([s.count.close, s.cash, s.rate], [1, 1500, 100]);
  assert.equal(priority(b, '2030-01-01').level, 'P0');
  assert.ok(workOrder(b, a, '2030-01-01') < 0);
});
test('étalement : jours ouvrés, quota et date minimale', () => {
  const ps = load(...[1,2,3].map(i => rec(String(i), 'N '+i, {nextDate:'01/01/2029'}))).prospects;
  ps[2].strategy.notBefore = '2030-02-01';
  const plan = spreadPlan(ps, {start:'2030-01-05', perDay:1}, '2030-01-01');
  assert.deepEqual(plan.map(x => x.date).sort(), ['2030-01-07','2030-01-08','2030-02-01']);
});
test('téléphone international et freins', () => {
  assert.equal(intlPhone('06 00 00 00 00'), '33600000000');
  assert.deepEqual(classifyBrake(''), ['Frein inconnu']);
  assert.ok(classifyBrake('en parler à ma femme, budget serré').includes('Conjoint ou associé'));
});
test('fusion : un fichier brut n’écrase pas une fiche enrichie', () => {
  const local = load(rec('1','A B',{comment:'enrichi'}));
  local.prospects[0].source.history = [{date:'2030-01-01'}];
  local.prospects[0].source.origin = 'Dossier';
  const s = merge(local, load(rec('1','A B',{comment:'brut', goal:'ajout'}))).db.prospects[0].source;
  assert.deepEqual([s.comment, s.origin, s.goal], ['enrichi','Dossier','ajout']);
});
test('le script du client voyage avec les données', () => {
  const db = parseImport({records:[rec('1','A B')], script:[['1. Titre','Texte']]});
  assert.deepEqual(merge(emptyDb(), db).db.script, [['1. Titre','Texte']]);
});
