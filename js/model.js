// Constantes et règles métier. Aucune donnée personnelle ici.
export const SCHEMA = 2;
export const STATUSES = ['À vérifier','À relancer','En attente','Pas de réponse','Rendez-vous fixé','Rendez-vous réalisé','En réflexion','À rappeler','Closé','Pas qualifié','Plus intéressé','Ne veut plus être contacté','Déjà closé par un autre entrepreneur','Projet reporté'];
export const TEMPS = ['Chaud','Tiède','Froid'];
export const PRIOS = ['P0','P1','P2','P3','P4'];
export const CHANNELS = ['Appel','WhatsApp','SMS','Email','Visio','Autre'];
export const TERMINAL = ['Closé','Pas qualifié','Plus intéressé','Ne veut plus être contacté','Déjà closé par un autre entrepreneur'];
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

export const tempTone = t => t === 'Chaud' ? 'hot' : t === 'Tiède' ? 'warm' : 'cold';
export function tone(p){
  const s = p.suivi.status;
  if (s === 'À vérifier') return tempTone(p.suivi.temperature);
  return ({'À relancer':'blue','À rappeler':'blue','Pas de réponse':'blue','En attente':'orange','En réflexion':'orange','Projet reporté':'orange',
    'Rendez-vous fixé':'violet','Rendez-vous réalisé':'lilac','Closé':'green','Plus intéressé':'grey','Pas qualifié':'lightgrey',
    [NO_CONTACT]:'darkred','Déjà closé par un autre entrepreneur':'darkgrey'})[s] || 'grey';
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
  const by = f => list.filter(f);
  const active = by(isActive);
  const treated = by(p => ['Closé','Pas qualifié','Plus intéressé','Rendez-vous réalisé','En réflexion','Projet reporté','Déjà closé par un autre entrepreneur'].includes(p.suivi.status));
  const closed = by(p => p.suivi.status === 'Closé');
  return {
    total: list.length, active: active.length,
    hot: active.filter(p => p.suivi.temperature === 'Chaud').length,
    warm: active.filter(p => p.suivi.temperature === 'Tiède').length,
    cold: active.filter(p => p.suivi.temperature === 'Froid').length,
    today: by(p => isToday(p,t)).length, late: by(p => isLate(p,t)).length, appts: by(p => hasAppt(p,t)).length,
    closed: closed.length, unqualified: by(p => p.suivi.status === 'Pas qualifié').length,
    noContact: by(p => p.suivi.status === NO_CONTACT).length,
    cash: list.reduce((n,p) => n + amountValue(p.suivi.amount), 0),
    treated: treated.length, rate: treated.length ? Math.round(closed.length / treated.length * 100) : null
  };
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
