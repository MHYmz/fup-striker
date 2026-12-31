// Constantes et règles métier. Aucune donnée personnelle ici.
export const SCHEMA = 2;
export const STATUSES = ['À vérifier','À relancer','En attente','Pas de réponse','Rendez-vous fixé','Rendez-vous réalisé','En réflexion','À rappeler','Closé','Pas qualifié','Plus intéressé','Ne veut plus être contacté','Déjà closé par un autre entrepreneur','Projet reporté','Pas closé','Ne passera jamais'];
export const TEMPS = ['Chaud','Tiède','Froid'];
export const PRIOS = ['P0','P1','P2','P3','P4'];
export const CHANNELS = ['Appel','WhatsApp','SMS','Email','Visio','Autre'];
export const TERMINAL = ['Closé','Ne passera jamais','Pas qualifié','Plus intéressé','Ne veut plus être contacté','Déjà closé par un autre entrepreneur'];
export const NO_CONTACT = 'Ne veut plus être contacté';
export const ACTIONS = ['Appel effectué','Appel sans réponse','SMS envoyé','Message WhatsApp envoyé','Email envoyé','Rendez-vous fixé','Engagement pris'];
export const RESOURCE_TYPES = ['Vidéo','Témoignage authentique','Étude de cas réelle','Document PDF','Lien YouTube','Accompagnement','Ressource pédagogique','Réponse à une objection'];
export const PROBLEMS = ['Budget','Financement','Timing','Confiance','Disponibilité','Besoin de réflexion','Conjoint ou associé','Projet pas assez mûr','Compréhension de l’offre','Autre prestataire','Autre','Frein inconnu'];

const pad = n => String(n).padStart(2,'0');
export const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
export const todayISO = () => isoDay(new Date());
export function parseDate(v){
  const s = String(v ?? '').trim(); let y,m,d,x;
  if ((x = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) [,y,m,d] = x;
  else if ((x = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})/))) [,d,m,y] = x;
  else return '';
  const t = new Date(+y, m-1, +d);
  return t.getMonth() === m-1 && t.getDate() === +d ? isoDay(t) : '';
}
export const fmtDate = v => { const d = parseDate(v); return d ? d.split('-').reverse().join('/') : '—'; };
export function addDays(iso, n){ const [y,m,d] = iso.split('-').map(Number); return isoDay(new Date(y, m-1, d+n)); }
export const fold = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();

export const isActive = p => !TERMINAL.includes(p.suivi.status);
export const isLate = (p, t = todayISO()) => isActive(p) && !!p.suivi.nextDate && p.suivi.nextDate < t;
export const isToday = (p, t = todayISO()) => isActive(p) && p.suivi.nextDate === t;
export const apptDay = p => parseDate(p.suivi.appointment);
export const hasAppt = (p, t = todayISO()) => isActive(p) && !!apptDay(p) && apptDay(p) >= t;

/** Les six statuts affichés. Les anciens statuts enregistrés sont regroupés, jamais réécrits. */
export const GROUPS = [
  {key:'relance', label:'À relancer', color:'#0B6BCB', set:'À relancer', from:['À vérifier','À relancer','À rappeler','Pas de réponse','En attente']},
  {key:'reflexion', label:'En réflexion', color:'#A85B00', set:'En réflexion', from:['En réflexion','Projet reporté','Rendez-vous réalisé']},
  {key:'rdv', label:'RDV fixé', color:'#6A45C4', set:'Rendez-vous fixé', from:['Rendez-vous fixé']},
  {key:'close', label:'Closé', color:'#0E7A4E', set:'Closé', from:['Closé']},
  {key:'pasclose', label:'Pas closé', color:'#C2491D', set:'Pas closé', from:['Pas closé','Plus intéressé','Déjà closé par un autre entrepreneur']},
  {key:'jamais', label:'Ne passera jamais', color:'#C41E45', set:'Ne passera jamais', from:['Ne passera jamais','Pas qualifié',NO_CONTACT]}
];
export const groupOf = p => GROUPS.find(g => g.from.includes(p.suivi.status)) || GROUPS[0];
export const REASONS = ['Budget','Pas le bon moment','Conjoint ou associé','Manque de confiance','Ne répond plus','Projet abandonné','Autre raison'];
export function reasonOf(p){
  const s = p.suivi;
  if (s.status === NO_CONTACT) return NO_CONTACT;
  if (s.reason === 'Autre raison') return s.reasonText || 'Autre raison';
  if (s.reason) return s.reason;
  return ({'Pas qualifié':'Pas qualifié','Plus intéressé':'Plus intéressé','Déjà closé par un autre entrepreneur':'Closé ailleurs'})[s.status] || '';
}

/** Priorité effective et sa raison. Un choix manuel l'emporte toujours. */
export function priority(p, t = todayISO()){
  const s = p.suivi;
  if (s.priorityManual) return {level: s.priority, why: 'choix manuel'};
  if (hasAppt(p, t) && apptDay(p) <= addDays(t, 2)) return {level:'P0', why:'rendez-vous sous 48 h'};
  const base = PRIOS.includes(s.priority) ? s.priority : 'P4';
  if (s.commitment && s.nextDate && s.nextDate <= t && base > 'P1') return {level:'P1', why:'engagement pris et échéance atteinte'};
  return {level: base, why: 'priorité du dossier'};
}
export function workOrder(a, b, t = todayISO()){
  const rank = p => [isActive(p)?0:1, apptDay(p) === t ? 0 : 1, (isLate(p,t)||isToday(p,t))?0:1,
    priority(p,t).level, TEMPS.indexOf(p.suivi.temperature), p.suivi.nextDate || '9999', fold(p.source.name)].join('|');
  return rank(a).localeCompare(rank(b));
}

export function stats(list, t = todayISO()){
  const count = Object.fromEntries(GROUPS.map(g => [g.key, 0])), reasons = {};
  for (const p of list){
    const g = groupOf(p).key; count[g]++;
    if (g === 'pasclose' || g === 'jamais'){ const r = reasonOf(p) || 'Raison à saisir'; reasons[r] = (reasons[r] || 0) + 1; }
  }
  const active = list.filter(isActive), done = count.close + count.pasclose + count.jamais;
  return {total: list.length, count, reasons, active: active.length, hot: active.filter(p => p.suivi.temperature === 'Chaud').length,
    today: list.filter(p => isToday(p,t) || apptDay(p) === t && isActive(p)).length, late: list.filter(p => isLate(p,t)).length,
    cash: list.reduce((n,p) => n + amountValue(p.suivi.amount), 0), rate: done ? Math.round(count.close / done * 100) : null};
}
export const amountValue = v => { const n = Number(String(v ?? '').replace(/[^\d,.-]/g,'').replace(',','.')); return Number.isFinite(n) ? n : 0; };

/** Répartit les échéances passées sur les prochains jours ouvrés, par priorité. Ne modifie rien. */
export function spreadPlan(list, {start, perDay, holidays = []}, t = todayISO()){
  const queue = list.filter(p => isLate(p,t)).sort((a,b) => workOrder(a,b,t));
  const used = new Map(), plan = [];
  for (const p of queue){
    let day = [start, p.strategy?.notBefore || ''].sort()[1];
    for (;;){
      const [y,m,d] = day.split('-').map(Number), wd = new Date(y,m-1,d).getDay();
      if (wd !== 0 && wd !== 6 && !holidays.includes(day.slice(5)) && (used.get(day)||0) < perDay) break;
      day = addDays(day, 1);
    }
    used.set(day, (used.get(day)||0) + 1); plan.push({id:p.id, date:day});
  }
  return plan;
}

export function classifyBrake(text){
  const s = fold(text); if (!s || s.startsWith('non renseigne')) return ['Frein inconnu'];
  const rules = [['Budget',/budget|prix|tresorerie|fonds|salaire|paie|epargne|cher|mensualit/],['Financement',/financ|pret|credit|cpf|france travail|banque/],
    ['Timing',/plus tard|calendrier|delai|report|202[7-9]|mois prochain/],['Confiance',/mefian|confiance|arnaque|doute|peur|echaud/],
    ['Disponibilité',/dispo|planning|horaire|temps/],['Besoin de réflexion',/reflech|reflexion/],['Conjoint ou associé',/femme|mari\b|conjoint|compagn|associe|epouse|parents|mere|pere/],
    ['Autre prestataire',/prestataire|compare|franchise/]];
  const found = rules.filter(([,r]) => r.test(s)).map(([n]) => n);
  return found.length ? found : ['Autre'];
}
