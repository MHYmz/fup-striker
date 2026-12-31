// Import, fusion, exclusions, doublons, export. Fonctions pures.
import {SCHEMA, STATUSES, TEMPS, PRIOS, NO_CONTACT, fold, parseDate} from './model.js';

export const emptyDb = () => ({schema:SCHEMA, prospects:[], notes:[], activity:[], resources:[], exclusions:[], script:[], drafts:{}, prefs:{}, exportedAt:''});
const str = v => v === null || v === undefined ? '' : typeof v === 'object' ? '' : String(v).slice(0, 20000);
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const list = v => Array.isArray(v) ? v : [];
export const validPhone = v => { const n = str(v).replace(/[^\d+]/g,''); return n.replace('+','').length >= 8 ? n : ''; };
export const validEmail = v => /^[^\s@<>?&"']+@[^\s@<>?&"']+\.[a-z]{2,}$/i.test(str(v).trim()) ? str(v).trim() : '';
export const intlPhone = v => { const n = validPhone(v); if (!n) return '';
  if (n.startsWith('+')) return n.slice(1); if (n.startsWith('00')) return n.slice(2);
  return /^0[1-79]\d{8}$/.test(n) ? '33' + n.slice(1) : ''; };
export const safeUrl = v => { try { const u = new URL(str(v).trim()); return ['https:','http:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };

const pickStatus = v => fold(v) === 'converti' ? 'Closé' : STATUSES.find(s => fold(s) === fold(v)) || 'À vérifier';
const pickTemp = v => TEMPS.find(t => fold(t) === fold(v)) || 'Froid';

export function normSuivi(s){
  s = obj(s);
  const out = {temperature:pickTemp(s.temperature), priority:PRIOS.includes(s.priority)?s.priority:'P4', priorityManual:!!s.priorityManual,
    status:pickStatus(s.status), check:str(s.check)||'Non vérifié', nextDate:parseDate(s.nextDate), appointment:str(s.appointment),
    channel:str(s.channel)||'Appel', amount:str(s.amount), lastContact:parseDate(s.lastContact), commitment:str(s.commitment),
    action:str(s.action), reason:str(s.reason), reasonText:str(s.reasonText), phone:str(s.phone), email:str(s.email)};
  if (out.status === NO_CONTACT){ out.nextDate = ''; out.appointment = ''; }
  return out;
}

/** Ancien format (JSON du Google Sheet ou sauvegarde de la version 1). */
function fromRecord(r, i){
  const id = str(r.id).trim() || `IMP-${fold(r.name).replace(/\W+/g,'-')}-${i}`;
  const source = {name:str(r.name).trim(), closer:str(r.closer), origin:'Import JSON / CSV', phone:str(r.phone), email:str(r.email),
    temperature:pickTemp(r.temperature), page:str(r.page), lastCall:parseDate(r.lastCall), comment:str(r.comment), objection:str(r.objection),
    promise:str(r.promise), offer:str(r.offer), goal:str(r.goal), angle:str(r.angle), links:safeUrl(r.fathom)?[safeUrl(r.fathom)]:[], history:[], dossier:{}, alerts:[]};
  return {id, source, suivi:normSuivi(r), strategy:{}};
}
const normProspect = (p, i) => {
  const s = obj(p.source);
  if (!str(p.id).trim() || !str(s.name).trim()) return null;
  return {id:str(p.id).trim(), source:{...s, name:str(s.name).trim(), links:list(s.links).map(safeUrl).filter(Boolean), history:list(s.history).map(obj), dossier:obj(s.dossier), alerts:list(s.alerts).map(str)},
    suivi:normSuivi(p.suivi), strategy:obj(p.strategy)};
};

export function parseImport(input){
  if (Array.isArray(input)) input = {records:input};
  input = obj(input);
  const db = emptyDb();
  if (Array.isArray(input.prospects)) db.prospects = input.prospects.map(obj).map(normProspect).filter(Boolean);
  else if (Array.isArray(input.records)){
    db.prospects = input.records.map(obj).map(fromRecord).filter(p => p.source.name);
    for (const r of input.records.map(obj)) if (str(r.notes).trim())
      db.notes.push({id:`N-v1-${str(r.id)}`, prospectId:str(r.id), at:'', channel:'Autre', summary:str(r.notes), info:'', brake:'', commitment:'', nextAction:'', nextDate:''});
    for (const [i,h] of list(input.history).map(obj).entries())
      db.activity.push({id:`A-v1-${str(h.id)}-${i}-${str(h.at)}`, prospectId:str(h.id), at:str(h.at), type:str(h.action), comment:str(h.details)});
  } else throw new Error('Format non reconnu : liste « prospects » ou « records » attendue.');
  db.notes.push(...list(input.notes).map(obj)); db.activity.push(...list(input.activity).map(obj));
  db.resources = list(input.resources).map(obj); db.exclusions = list(input.exclusions).map(obj);
  db.script = list(input.script).filter(Array.isArray).map(x => [str(x[0]), str(x[1])]);
  db.drafts = obj(input.drafts); db.prefs = obj(input.prefs);
  return db;
}

const tokens = v => fold(v).replace(/[^a-z ]/g,' ').split(' ').filter(t => t.length > 1);
const digits = v => { const n = str(v).replace(/\D/g,''); return n.length >= 8 ? n.slice(-9) : ''; };
/** 'exclu' sur email, téléphone ou nom complet identique ; 'ambigu' sur un nom de famille commun. */
export function matchExclusion(p, exclusions){
  const mail = fold(p.source.email), tel = digits(p.source.phone), name = tokens(p.source.name);
  let ambiguous = false;
  for (const x of exclusions){
    if (list(x.emails).some(e => mail && fold(e) === mail) || list(x.phones).some(n => tel && digits(n) === tel)) return 'exclu';
    for (const alias of [x.name, ...list(x.aliases)]){
      const a = tokens(alias); if (!a.length) continue;
      if (a.length > 1 && a.every(t => name.includes(t))) return 'exclu';
      if (a.length > 1 && name.includes(a[a.length-1])) ambiguous = true;
    }
  }
  return ambiguous ? 'ambigu' : '';
}

export function findDuplicates(prospects){
  const seen = new Map(), out = [];
  for (const p of prospects) for (const [kind,key] of [['email',fold(validEmail(p.source.email))],['téléphone',digits(p.source.phone)],['nom',tokens(p.source.name).sort().join(' ')]]){
    if (!key) continue; const k = kind+':'+key;
    if (seen.has(k) && seen.get(k) !== p.id) out.push({a:seen.get(k), b:p.id, kind}); else seen.set(k, p.id);
  }
  return out;
}

const union = (a, b) => { const m = new Map(a.map(x => [x.id || JSON.stringify(x), x])); for (const x of b){ const k = x.id || JSON.stringify(x); if (!m.has(k)) m.set(k, x); } return [...m.values()]; };

/** Fusion non destructive : le suivi local reste, sauf si overwrite est demandé. */
export function merge(local, incoming, {overwrite = false} = {}){
  const byId = new Map(local.prospects.map(p => [p.id, p]));
  const report = {added:0, updated:0, excluded:[], ambiguous:[], sameNameOtherId:[]};
  const exclusions = union(local.exclusions, incoming.exclusions);
  const names = new Map(local.prospects.map(p => [tokens(p.source.name).sort().join(' '), p.id]));
  for (const p of incoming.prospects){
    const m = matchExclusion(p, exclusions);
    if (m === 'exclu'){ report.excluded.push(p.source.name); continue; }
    if (m === 'ambigu') report.ambiguous.push(p.source.name);
    const old = byId.get(p.id);
    if (!old){
      const other = names.get(tokens(p.source.name).sort().join(' '));
      if (other){ report.sameNameOtherId.push(`${p.source.name} (${p.id} / ${other})`); continue; }
      byId.set(p.id, p); report.added++; continue;
    }
    const source = {...old.source};
    // Un fichier brut (sans historique) complète les trous sans écraser une fiche enrichie.
    const empty = v => !v || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Object.keys(v).length);
    const poorer = !!old.source.history?.length && !p.source.history?.length;
    for (const [k,v] of Object.entries(p.source)) if (!empty(v) && (!poorer || empty(source[k]))) source[k] = v;
    byId.set(p.id, {id:p.id, source, suivi: overwrite ? p.suivi : old.suivi,
      strategy: overwrite ? p.strategy : {...old.strategy, ...p.strategy, ...obj(old.strategy.edits), edits:old.strategy.edits}});
    report.updated++;
  }
  const prospects = [...byId.values()].filter(p => matchExclusion(p, exclusions) !== 'exclu');
  return {db:{...local, script:incoming.script?.length ? incoming.script : local.script, prospects, exclusions, notes:union(local.notes, incoming.notes), activity:union(local.activity, incoming.activity),
    resources:union(local.resources, incoming.resources)}, report};
}

const CSV_COLS = [['id','ID'],['name','Prospect'],['temperature','Température'],['priority','Priorité dossier'],['status','Statut suivi'],['reason','Raison'],['reasonText','Précision'],['check','Contrôle préalable'],
  ['nextDate','Prochaine relance'],['appointment','RDV'],['channel','Canal conseillé'],['closer','Ancienne closer'],['lastCall','Dernier appel'],['phone','Téléphone'],['email','Email'],
  ['comment','Commentaire dossier'],['objection','Frein historique'],['promise','Échéance annoncée'],['offer','Offre historique'],['goal','Objectif'],['angle','Angle historique (à adapter)'],['amount','CA encaissé €'],['page','Page PDF'],['notes','Notes de suivi']];
export function toCSV(db){
  const cell = v => { let s = str(v); if (/^[=+\-@\t\r]/.test(s) && !/^\+[\d ]+$/.test(s)) s = "'" + s; return `"${s.replace(/"/g,'""')}"`; };
  const rows = db.prospects.map(p => { const r = {...p.source, ...p.suivi, id:p.id, phone:p.suivi.phone||p.source.phone, email:p.suivi.email||p.source.email,
    notes:db.notes.filter(n => n.prospectId === p.id).map(n => n.summary).join(' | ')}; return CSV_COLS.map(([k]) => cell(r[k])).join(';'); });
  return '\uFEFF' + [CSV_COLS.map(c => cell(c[1])).join(';'), ...rows].join('\r\n');
}
export function parseCSV(raw){
  raw = raw.replace(/^\uFEFF/,'');
  const first = raw.split(/\r?\n/,1)[0], sep = first.split(';').length > first.split(',').length ? ';' : ',';
  const lines = []; let row = [], cell = '', q = false;
  for (let i = 0; i < raw.length; i++){
    const c = raw[i];
    if (c === '"'){ if (q && raw[i+1] === '"'){ cell += '"'; i++; } else q = !q; }
    else if (c === sep && !q){ row.push(cell); cell = ''; }
    else if ((c === '\n' || c === '\r') && !q){ if (c === '\r' && raw[i+1] === '\n') i++; row.push(cell); lines.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (q) throw new Error('CSV invalide : guillemets non fermés.');
  row.push(cell); lines.push(row);
  const head = lines.shift().map(h => CSV_COLS.find(c => fold(c[1]) === fold(h) || c[0] === fold(h))?.[0] || h);
  if (!head.includes('name')) throw new Error('Colonne « Prospect » introuvable.');
  return {records: lines.filter(r => r.some(Boolean)).map(r => Object.fromEntries(head.map((h,i) => [h, r[i] || ''])))};
}
