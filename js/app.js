import {todayISO, addDays, workOrder, isActive, groupOf, GROUPS, NO_CONTACT, TERMINAL, spreadPlan} from './model.js';
import {emptyDb, parseImport, parseCSV, merge, toCSV, normSuivi, safeUrl, matchExclusion} from './data.js';
import {loadDb, saveDb, clearDb, migrate} from './store.js';
import {demoInput} from './demo.js';
import {fillScript, setScript} from './script.js';
import {home, prospects, agenda, bilan, filtered} from './views/lists.js';
import {fiche} from './views/fiche.js';
import {scriptPage, resources, journal, settings, newProspect} from './views/other.js';

const $ = s => document.querySelector(s);
let db = emptyDb(), query = '', limit = 30, queue = [], tab = '', importMode = 'merge', readOnly = false;
let spread = {start:addDays(todayISO(),1), perDay:12};
const NAV = [['accueil','Accueil'],['prospects','Prospects'],['agenda','Agenda'],['bilan','Bilan'],['reglages','Réglages']];
const narrow = () => matchMedia('(max-width:900px)').matches;
const uid = () => crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
const route = () => { const [v, id] = location.hash.slice(1).split('/'); return {view:v || 'accueil', id:id ? decodeURIComponent(id) : ''}; };
const find = id => db.prospects.find(p => p.id === id);
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('fup-striker') : null;

function toast(msg){ const e = $('#toast'); e.textContent = msg; e.className = 'show'; clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', 3500); }
async function persist(){
  if (readOnly) return;
  try { await saveDb(db); channel?.postMessage('saved'); }
  catch { toast('Sauvegarde impossible : exporte tes données maintenant.'); }
}
const log = (id, type, comment = '') => db.activity.push({id:uid(), prospectId:id, at:new Date().toISOString(), type, comment});

function render(){
  setScript(db.script);
  const {view, id} = route(), y = window.scrollY, active = document.activeElement, content = $('#content');
  const opened = [...content.querySelectorAll('details')].map(d => d.open), prev = content.dataset.route;
  const focus = active?.id === 'q' || active?.id === 'search' ? [active.id, active.selectionStart] : null;
  let html;
  if (!db.prospects.length && !['reglages','script','ressources','nouveau'].includes(view))
    html = '<section class="box welcome"><img src="assets/logo.png" alt="HYGILAS Academy"><h1>FUP STRIKER</h1><p>Importe ton fichier JSON enrichi pour charger ton portefeuille. Il reste sur cet appareil.</p><button class="btn primary wide" data-act="import">Importer mon fichier</button><button class="btn wide" data-act="demo">Voir une démo fictive</button></section>';
  else if (view === 'fiche'){
    const p = find(id);
    if (!tab || tab === 'tout' && narrow()) tab = narrow() ? 'suivi' : 'tout';
    if (p && !queue.includes(id)) queue = db.prospects.filter(x => isActive(x) || x.id === id).sort(workOrder).map(x => x.id);
    html = p ? fiche(db, p, tab, queue) : '<p class="empty">Fiche introuvable.</p>';
  }
  else html = ({prospects:() => prospects(db, id || 'tous', query, limit), agenda:() => agenda(db, id), bilan:() => bilan(db), reglages:() => settings(db, spread),
    script:scriptPage, ressources:() => resources(db), journal:() => journal(db), nouveau:newProspect}[view] || (() => home(db)))();
  const key = location.hash + tab;
  content.innerHTML = html; content.dataset.route = key;
  if (prev === key){ content.querySelectorAll('details').forEach((d,i) => { if (i < opened.length) d.open = opened[i]; }); window.scrollTo(0,y); }
  const search = $('#search'); if (search) search.value = query;
  if (focus){ const e = document.getElementById(focus[0]); e?.focus(); try { e?.setSelectionRange(focus[1], focus[1]); } catch { /* champ sans sélection */ } }
  const current = view === 'fiche' ? 'prospects' : ['script','ressources','journal'].includes(view) ? 'reglages' : view;
  $('#nav').innerHTML = NAV.map(([k,l]) => `<a href="#${k}" class="${current===k?'on':''}" data-clear="1">${l}</a>`).join('');
}

/** Applique une modification au suivi d'une fiche, avec ses règles et son journal. */
function update(id, patch){
  const p = find(id); if (!p) return;
  const before = {...p.suivi};
  if (patch.status === NO_CONTACT && !confirm('Marquer « Ne veut plus être contacté » ? Les dates et rendez-vous seront effacés.')) return render();
  if (before.status === NO_CONTACT && patch.status && patch.status !== NO_CONTACT && !confirm('Cette personne avait demandé à ne plus être contactée. A-t-elle elle-même repris contact ?')) return render();
  if ('appointment' in patch) patch.appointment = patch.appointment.replace('T',' ');
  p.suivi = normSuivi({...p.suivi, ...patch, ...('priority' in patch ? {priorityManual:true} : {})});
  if (TERMINAL.includes(p.suivi.status)){ p.suivi.nextDate = ''; p.suivi.appointment = ''; }
  else if (patch.appointment) p.suivi.status = 'Rendez-vous fixé';
  const labels = {status:'Statut', reason:'Raison', temperature:'Température', nextDate:'Prochain rappel', appointment:'Rendez-vous', commitment:'Engagement pris'};
  for (const [k,label] of Object.entries(labels)) if (before[k] !== p.suivi[k]) log(id, label, `${before[k] || '—'} → ${p.suivi[k] || '—'}`);
  persist(); render();
}

function setStatus(id, key){
  const p = find(id), g = GROUPS.find(x => x.key === key);
  if (!p || groupOf(p).key === key) return;
  const why = key === 'pasclose' || key === 'jamais';
  update(id, {status:g.set, ...(why ? {} : {reason:'', reasonText:''})});
  if (why) toast('Choisis la raison.');
}

function addNote(id){
  const p = find(id), text = (db.drafts[id]?.summary || '').trim();
  if (!text) return toast('Écris une note avant de l’enregistrer.');
  db.notes.push({id:uid(), prospectId:id, at:new Date().toISOString(), channel:p.suivi.channel, summary:text, info:'', brake:'', commitment:'', nextAction:'', nextDate:''});
  log(id, 'Note ajoutée', text);
  p.suivi.lastContact = todayISO();
  delete db.drafts[id]; persist(); render(); toast('Note ajoutée à l’historique.');
}

function download(name, text, type){
  const url = URL.createObjectURL(new Blob([text], {type})), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function importFile(file){
  try {
    if (file.size > 30e6) throw new Error('Fichier trop volumineux (30 Mo maximum).');
    const text = await file.text();
    const raw = file.name.toLowerCase().endsWith('.csv') ? parseCSV(text) : JSON.parse(text);
    if (importMode === 'restore'){
      const next = raw.schema ? migrate(parseImport(raw)) : parseImport(raw);
      if (!confirm(`Remplacer TOUTES les données locales par ${next.prospects.length} fiches ?`)) return;
      db = {...emptyDb(), ...next};
    } else {
      const incoming = parseImport(raw);
      const base = db.prefs.demo ? emptyDb() : db;
      const {report} = merge(base, incoming);
      const msg = `Aperçu\n\nNouvelles fiches : ${report.added}\nFiches complétées : ${report.updated}\nExclues : ${report.excluded.length}\nIdentités à vérifier : ${report.ambiguous.length}\nMême nom, autre identifiant (non importées) : ${report.sameNameOtherId.length}\n\nTes notes, statuts, dates et rendez-vous sont conservés. Continuer ?`;
      if (!confirm(msg)) return;
      const overwrite = report.updated > 0 && confirm('Option : remplacer aussi ton suivi local (statuts, dates, RDV) par celui du fichier ?\n\nAnnuler = conserver ton suivi (recommandé).') && confirm('Confirmer le remplacement de ton suivi local ?');
      db = merge(base, incoming, {overwrite}).db;
    }
    await persist(); navigator.storage?.persist?.(); location.hash = 'accueil'; render(); toast(`${db.prospects.length} fiches disponibles.`);
  } catch (e) { toast('Import impossible : ' + e.message); }
  finally { $('#file').value = ''; }
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-clear]')){ query = ''; limit = 30; if (location.hash === e.target.closest('a')?.getAttribute('href')) render(); }
  const list = e.target.closest('a.pcard, a.mini, a.hot');
  if (list) queue = [...list.parentElement.querySelectorAll('a.pcard, a.mini, a.hot')].map(a => decodeURIComponent(a.getAttribute('href').split('/')[1]));
  if (list?.classList.contains('pcard') && route().view === 'prospects') queue = filtered(db, route().id || 'tous', query).map(p => p.id);
  if (list) tab = '';
  const el = e.target.closest('button');
  if (!el) return;
  const d = el.dataset;
  if (d.status) return setStatus(d.id, d.status);
  if (d.pick === 'reason') return update(d.id, d.value === NO_CONTACT ? {status:NO_CONTACT} : {reason:d.value, ...(find(d.id).suivi.status === NO_CONTACT ? {status:'Ne passera jamais'} : {})});
  if (d.pick) return update(d.id, {[d.pick]:d.value});
  if (d.plan) return update(d.id, {nextDate:addDays(todayISO(), Number(d.plan))});
  if (d.note) return addNote(d.note);
  if (d.log){ log(d.id, d.log); find(d.id).suivi.lastContact = todayISO(); persist(); render(); return toast(d.log + ' : enregistré.'); }
  if (d.tab){ tab = d.tab; return render(); }
  if (d.go){ location.hash = 'fiche/' + encodeURIComponent(d.go); return; }
  if (d.delres){ if (confirm('Supprimer cette ressource ?')){ db.resources = db.resources.filter(r => r.id !== d.delres); persist(); render(); } return; }
  switch (d.act){
    case 'import': importMode = 'merge'; return $('#file').click();
    case 'restore': importMode = 'restore'; return $('#file').click();
    case 'demo': db = {...parseImport(demoInput()), prefs:{demo:true}}; persist(); return render();
    case 'more': limit += 30; return render();
    case 'calls': { queue = filtered(db, 'appeler', '').map(p => p.id); if (!queue.length) queue = db.prospects.filter(isActive).sort(workOrder).map(p => p.id);
      if (!queue.length) return toast('Aucun prospect à appeler.'); tab = 'script'; location.hash = 'fiche/' + encodeURIComponent(queue[0]); return; }
    case 'export': db.exportedAt = todayISO(); download(`FUP_STRIKER_SAUVEGARDE_${todayISO()}.json`, JSON.stringify(db, null, 1), 'application/json'); persist(); return render();
    case 'csv': return download(`FUP_STRIKER_${todayISO()}.csv`, toCSV(db), 'text/csv;charset=utf-8');
    case 'copy': return void navigator.clipboard?.writeText(fillScript().map(x => x.join('\n')).join('\n\n')).then(() => toast('Script copié.'), () => toast('Copie impossible.'));
    case 'spread': { const planned = spreadPlan(db.prospects, {...spread, holidays:['01-01']}); if (!confirm(`Modifier le prochain rappel de ${planned.length} fiches ? Les dates du dossier sont conservées.`)) return;
      for (const {id,date} of planned){ const p = find(id); log(id, 'Prochain rappel', `${p.suivi.nextDate} → ${date} (étalement)`); p.suivi.nextDate = date; } persist(); render(); return toast('Dates étalées.'); }
    case 'wipe': if (confirm('Tout effacer ? Exporte d’abord une sauvegarde.') && confirm('Confirmation définitive : effacer toutes les données locales ?')){ db = emptyDb(); clearDb().then(render); } return;
  }
});
document.addEventListener('change', e => {
  const d = e.target.dataset;
  if (e.target.id === 'file') return e.target.files[0] && importFile(e.target.files[0]);
  if (d.set) return update(d.id, {[d.set]:e.target.value});
  if (d.spread){ spread[d.spread] = d.spread === 'perDay' ? Math.min(50, Math.max(1, Number(e.target.value) || 12)) : (e.target.value > todayISO() ? e.target.value : todayISO()); return render(); }
  if (d.strategy){ const p = find(d.id); p.strategy = {...p.strategy, [d.strategy]:e.target.value, edits:{...p.strategy.edits, [d.strategy]:e.target.value}}; persist(); return; }
  if (d.draft) persist();
});
document.addEventListener('input', e => {
  const d = e.target.dataset;
  if (d.draft){ (db.drafts[d.id] ||= {})[d.draft] = e.target.value; clearTimeout(persist.t); persist.t = setTimeout(persist, 500); }
  if (e.target.id === 'q'){ query = e.target.value; limit = 30; render(); }
  if (e.target.id === 'search'){ query = e.target.value; limit = 30; if (route().view !== 'prospects') location.hash = 'prospects'; else render(); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  if (e.target.id === 'newForm'){
    const p = parseImport({records:[{id:'NEW-' + uid(), name:f.name, phone:f.phone, email:f.email, comment:f.note, status:'À relancer', temperature:'Tiède', nextDate:todayISO()}]}).prospects[0];
    if (!p) return toast('Indique un nom.');
    if (matchExclusion(p, db.exclusions) === 'exclu') return toast('Cette personne est exclue du portefeuille.');
    if (db.prefs.demo) db = emptyDb();
    db.prospects.push(p); log(p.id, 'Fiche créée'); persist(); tab = ''; location.hash = 'fiche/' + encodeURIComponent(p.id); return;
  }
  if (e.target.id !== 'resForm') return;
  if (f.url && !safeUrl(f.url)) return toast('Lien non valide.');
  db.resources.push({id:uid(), ...f, url:safeUrl(f.url)}); persist(); render();
});
let shown = route();
window.addEventListener('hashchange', () => { const next = route(); if (next.view !== shown.view) limit = 30; if (next.view === 'fiche' && shown.view !== 'fiche' && tab !== 'script') tab = ''; shown = next; render(); window.scrollTo(0,0); });
if (channel) channel.onmessage = async () => { db = await loadDb(); render(); };

(async () => {
  try { db = await loadDb(); } catch (e) { readOnly = true; toast(e.message); }
  // Fichier complet : les fiches embarquées sont chargées au premier lancement seulement.
  const seed = document.getElementById('seed');
  if (seed && !readOnly && !db.prospects.length){ db = parseImport(JSON.parse(seed.textContent)); await persist(); }
  render();
})();
