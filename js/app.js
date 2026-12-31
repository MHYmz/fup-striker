import {todayISO, addDays, stats, workOrder, isActive, NO_CONTACT, TERMINAL, spreadPlan} from './model.js';
import {emptyDb, parseImport, parseCSV, merge, toCSV, normSuivi, safeUrl} from './data.js';
import {loadDb, saveDb, clearDb, migrate} from './store.js';
import {demoInput} from './demo.js';
import {fillScript, setScript} from './script.js';
import {h} from './ui.js';
import {dashboard, prospects, pipeline, agenda, activity, freshFilters, filtered} from './views/lists.js';
import {fiche, callMode} from './views/fiche.js';
import {scriptPage, resources, dataPage} from './views/other.js';

const $ = s => document.querySelector(s);
let db = emptyDb(), filters = freshFilters(), page = 1, queue = [], qi = 0, importMode = 'merge', readOnly = false;
let cal = {mode:'semaine', day:todayISO()}, spread = {start:addDays(todayISO(),1), perDay:12};
const NAV = [['tableau','Tableau de bord'],['prospects','Base prospects'],['appel','Mode appel'],['pipeline','Pipeline'],['agenda','Agenda'],['activite','Activité'],['script','Script d’appel'],['ressources','Ressources'],['donnees','Données et sauvegardes']];
const uid = () => crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
const route = () => { const [v, id] = location.hash.slice(1).split('/'); return {view:v || 'tableau', id:id ? decodeURIComponent(id) : ''}; };
const find = id => db.prospects.find(p => p.id === id);
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('fup-striker') : null;

function toast(msg){ const e = $('#toast'); e.textContent = msg; e.className = 'show'; clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', 3500); }
async function persist(){
  if (readOnly) return;
  try { await saveDb(db); $('#saved').textContent = 'Sauvegardé sur cet appareil'; channel?.postMessage('saved'); }
  catch { $('#saved').textContent = 'Échec de sauvegarde'; toast('Sauvegarde impossible : exporte tes données maintenant.'); }
}
const log = (id, type, comment = '') => db.activity.push({id:uid(), prospectId:id, at:new Date().toISOString(), type, comment});

function buildQueue(startId){
  const eligible = db.prospects.filter(isActive).sort(workOrder).map(p => p.id);
  queue = eligible; qi = Math.max(0, queue.indexOf(startId));
  if (startId && !queue.includes(startId)) queue = [startId, ...queue];
}

function render(){
  setScript(db.script);
  const {view, id} = route(), y = window.scrollY, active = document.activeElement;
  const opened = [...document.querySelectorAll('details')].map(d => d.open), prev = $('#content').dataset.route;
  const focus = active?.id === 'q' ? active.selectionStart : null;
  let html;
  if (!db.prospects.length && !['donnees','script','ressources'].includes(view))
    html = '<section class="card welcome"><h1>FUP STRIKER</h1><p>Importe ton fichier JSON enrichi pour charger ton portefeuille. Il reste sur cet appareil.</p><div class="row"><button class="btn primary" data-act="import">Importer mon fichier</button><button class="btn" data-act="demo">Voir une démo fictive</button></div></section>';
  else if (view === 'fiche') html = find(id) ? fiche(db, find(id)) : '<p class="empty">Fiche introuvable.</p>';
  else if (view === 'appel') html = callMode(db, queue, qi);
  else html = ({tableau:() => dashboard(db), prospects:() => prospects(db, filters, page), pipeline:() => pipeline(db), agenda:() => agenda(db, cal),
    activite:() => activity(db), script:scriptPage, ressources:() => resources(db), donnees:() => dataPage(db, spread)}[view] || (() => dashboard(db)))();
  const key = location.hash + (view === 'appel' ? queue[qi] : '');
  $('#content').innerHTML = html; $('#content').dataset.route = key;
  if (prev === key){ document.querySelectorAll('details').forEach((d,i) => { if (i < opened.length) d.open = opened[i]; }); window.scrollTo(0,y); }
  if (focus !== null && $('#q')){ $('#q').focus(); $('#q').setSelectionRange(focus, focus); }
  $('#nav').innerHTML = NAV.map(([k,l]) => `<a href="#${k}" class="${view===k||(view==='fiche'&&k==='prospects')?'on':''}">${l}</a>`).join('');
  const s = stats(db.prospects); $('#count').textContent = db.prospects.length ? `${s.today + s.late} à traiter · ${s.appts} RDV` : '';
}

function setField(id, key, value){
  const p = find(id); if (!p) return;
  const before = p.suivi[key];
  if (key === 'status' && value === NO_CONTACT && !confirm('Marquer « Ne veut plus être contacté » ? Les dates et rendez-vous seront effacés.')) return render();
  if (key === 'appointment') value = value.replace('T',' ');
  p.suivi = normSuivi({...p.suivi, [key]:value, ...(key === 'priority' ? {priorityManual:true} : {})});
  if (TERMINAL.includes(p.suivi.status)){ p.suivi.nextDate = ''; p.suivi.appointment = ''; }
  if (key === 'appointment' && p.suivi.appointment && isActive(p)) p.suivi.status = 'Rendez-vous fixé';
  if (before !== p.suivi[key]){
    const label = {status:'Modification du statut', temperature:'Modification de température', nextDate:'Prochaine action programmée', appointment:'Rendez-vous fixé', commitment:'Engagement pris'}[key];
    if (label) log(id, label, `${before || '—'} → ${p.suivi[key] || '—'}`);
  }
  persist(); render();
}

function addNote(id){
  const p = find(id), d = db.drafts[id] || {};
  if (!['summary','info','brake','commitment','nextAction'].some(k => d[k]?.trim())) return toast('La note est vide.');
  db.notes.push({id:uid(), prospectId:id, at:new Date().toISOString(), channel:d.channel || p.suivi.channel, summary:d.summary||'', info:d.info||'', brake:d.brake||'', commitment:d.commitment||'', nextAction:d.nextAction||'', nextDate:d.nextDate||''});
  log(id, 'Note ajoutée', d.summary || d.info || '');
  if (d.nextDate && isActive(p)){ p.suivi.nextDate = d.nextDate; log(id, 'Prochaine action programmée', d.nextDate); }
  if (d.commitment) p.suivi.commitment = d.commitment;
  p.suivi.lastContact = todayISO();
  delete db.drafts[id]; persist(); render(); toast('Note ajoutée.');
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
    await persist(); navigator.storage?.persist?.(); location.hash = 'tableau'; render(); toast(`${db.prospects.length} fiches disponibles.`);
  } catch (e) { toast('Import impossible : ' + e.message); }
  finally { $('#file').value = ''; }
}

document.addEventListener('click', e => {
  const el = e.target.closest('button');
  if (!e.target.closest('aside.side, #menu')) document.body.classList.remove('menu');
  if (!el) return;
  const d = el.dataset;
  if (el.id === 'menu') return void document.body.classList.toggle('menu');
  if (d.filter !== undefined){ filters = {...freshFilters(), ...JSON.parse(d.filter)}; page = 1; location.hash = 'prospects'; return render(); }
  if (d.page){ page = Math.max(1, page + Number(d.page)); render(); return window.scrollTo(0,0); }
  if (d.anchor){ const s = document.getElementById(d.anchor); s.open = true; return s.scrollIntoView({behavior:'smooth'}); }
  if (d.cal){ cal.mode = d.cal; return render(); }
  if (d.day){ cal = {mode: cal.mode === 'mois' && el.closest('.calendar') ? 'jour' : cal.mode, day:d.day}; return render(); }
  if (d.shift){ const n = Number(d.shift); if (cal.mode === 'mois'){ const [y,m] = cal.day.split('-').map(Number); const x = new Date(y, m-1+n, 1); cal.day = `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-01`; } else cal.day = addDays(cal.day, n * (cal.mode === 'semaine' ? 7 : 1)); return render(); }
  if (d.plan) return setField(d.id, 'nextDate', addDays(todayISO(), Number(d.plan)));
  if (d.note) return addNote(d.note);
  if (d.log){ const c = el.closest('section, details').querySelector('#actComment')?.value || ''; log(d.id, d.log, c); find(d.id).suivi.lastContact = todayISO(); persist(); render(); return toast(d.log + ' : enregistré.'); }
  if (d.call){ qi = Math.min(queue.length-1, Math.max(0, qi + Number(d.call))); render(); return window.scrollTo(0,0); }
  if (d.delres){ if (confirm('Supprimer cette ressource ?')){ db.resources = db.resources.filter(r => r.id !== d.delres); persist(); render(); } return; }
  switch (d.act){
    case 'import': importMode = 'merge'; return $('#file').click();
    case 'restore': importMode = 'restore'; return $('#file').click();
    case 'demo': db = {...parseImport(demoInput()), prefs:{demo:true}}; persist(); return render();
    case 'reset': filters = freshFilters(); page = 1; return render();
    case 'export': db.exportedAt = todayISO(); download(`FUP_STRIKER_SAUVEGARDE_${todayISO()}.json`, JSON.stringify(db, null, 1), 'application/json'); persist(); return render();
    case 'csv': return download(`FUP_STRIKER_${todayISO()}.csv`, toCSV(db), 'text/csv;charset=utf-8');
    case 'copy': return void navigator.clipboard?.writeText(fillScript().map(x => x.join('\n')).join('\n\n')).then(() => toast('Script copié.'), () => toast('Copie impossible.'));
    case 'spread': { const planned = spreadPlan(db.prospects, {...spread, holidays:['01-01']}); if (!confirm(`Modifier la prochaine relance de ${planned.length} fiches ? Les dates historiques du dossier sont conservées.`)) return;
      for (const {id,date} of planned){ const p = find(id); log(id, 'Prochaine action programmée', `${p.suivi.nextDate} → ${date} (étalement)`); p.suivi.nextDate = date; } persist(); render(); return toast('Dates étalées.'); }
    case 'wipe': if (confirm('Tout effacer ? Exporte d’abord une sauvegarde.') && confirm('Confirmation définitive : effacer toutes les données locales ?')){ db = emptyDb(); clearDb().then(render); } return;
  }
});
document.addEventListener('change', e => {
  const d = e.target.dataset;
  if (e.target.id === 'file') return e.target.files[0] && importFile(e.target.files[0]);
  if (d.set) return setField(d.id, d.set, e.target.value);
  if (d.f && d.f !== 'q'){ filters[d.f] = e.target.value; page = 1; return render(); }
  if (d.spread){ spread[d.spread] = d.spread === 'perDay' ? Math.min(50, Math.max(1, Number(e.target.value) || 12)) : (e.target.value > todayISO() ? e.target.value : todayISO()); return render(); }
  if (d.strategy){ const p = find(d.id); p.strategy = {...p.strategy, [d.strategy]:e.target.value, edits:{...p.strategy.edits, [d.strategy]:e.target.value}}; persist(); return; }
  if (d.draft) persist();
});
document.addEventListener('input', e => {
  const d = e.target.dataset;
  if (d.draft){ (db.drafts[d.id] ||= {})[d.draft] = e.target.value; clearTimeout(persist.t); persist.t = setTimeout(persist, 500); }
  if (e.target.id === 'q'){ filters.q = e.target.value; page = 1; render(); }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'resForm') return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  if (f.url && !safeUrl(f.url)) return toast('Lien non valide.');
  db.resources.push({id:uid(), ...f, url:safeUrl(f.url)}); persist(); render();
});
// Glisser-déposer du pipeline (le menu de chaque carte reste l'alternative).
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.kcard'); if (c) e.dataTransfer.setData('text/plain', c.dataset.id); });
document.addEventListener('dragover', e => { if (e.target.closest?.('[data-drop]')) e.preventDefault(); });
document.addEventListener('drop', e => { const col = e.target.closest?.('[data-drop]'); if (!col) return; e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (find(id)) setField(id, 'status', col.dataset.drop); });
window.addEventListener('hashchange', () => { const {view,id} = route(); if (view === 'appel' && (id || !queue.length)) buildQueue(id); render(); window.scrollTo(0,0); });
if (channel) channel.onmessage = async () => { db = await loadDb(); render(); };

(async () => {
  try { db = await loadDb(); } catch (e) { readOnly = true; toast(e.message); }
  // Fichier complet : les fiches embarquées sont chargées au premier lancement seulement.
  const seed = document.getElementById('seed');
  if (seed && !readOnly && !db.prospects.length){ db = parseImport(JSON.parse(seed.textContent)); await persist(); }
  if (route().view === 'appel') buildQueue(route().id);
  render();
})();
export {h};
