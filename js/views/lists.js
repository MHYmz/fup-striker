import {STATUSES, TEMPS, PRIOS, stats, workOrder, isActive, isLate, isToday, hasAppt, apptDay, tone, todayISO, addDays, fmtDate, fold, priority, NO_CONTACT, spreadPlan} from '../model.js';
import {h, badge, tags, dateLabel, head, row, options} from '../ui.js';

export const freshFilters = () => ({q:'', temp:'', status:'', closer:'', due:'', prio:'', sort:'work'});
const DUE = {today:'Aujourd’hui', late:'En retard', todo:'Aujourd’hui et retard', week:'7 prochains jours', none:'Sans prochaine action', appt:'Rendez-vous à venir'};
export function filtered(db, f){
  const t = todayISO(), q = fold(f.q);
  const notes = new Map(); for (const n of db.notes) notes.set(n.prospectId, (notes.get(n.prospectId)||'') + ' ' + n.summary);
  const due = {today:p=>isToday(p,t), late:p=>isLate(p,t), todo:p=>isToday(p,t)||isLate(p,t), week:p=>isActive(p)&&p.suivi.nextDate>=t&&p.suivi.nextDate<=addDays(t,7),
    none:p=>isActive(p)&&!p.suivi.nextDate&&!p.suivi.appointment, appt:p=>hasAppt(p,t)};
  const out = db.prospects.filter(p =>
    (!q || fold([p.id,p.source.name,p.source.phone,p.source.email,p.source.comment,p.source.objection,p.strategy.summary,notes.get(p.id)].join(' ')).includes(q)) &&
    (!f.temp || p.suivi.temperature === f.temp) && (!f.closer || p.source.closer === f.closer) &&
    (!f.status || (f.status === 'active' ? isActive(p) : p.suivi.status === f.status)) &&
    (!f.prio || priority(p,t).level === f.prio) && (!f.due || due[f.due](p)));
  return out.sort(f.sort === 'name' ? (a,b) => a.source.name.localeCompare(b.source.name,'fr') : f.sort === 'date' ? (a,b) => (a.suivi.nextDate||'9999').localeCompare(b.suivi.nextDate||'9999') : (a,b) => workOrder(a,b,t));
}

export function dashboard(db){
  const s = stats(db.prospects);
  const card = (label, n, filter, cls='') => `<button class="stat ${cls}" data-filter='${h(JSON.stringify(filter))}'><span>${label}</span><strong>${n}</strong></button>`;
  const todo = db.prospects.filter(p => isActive(p) && (isToday(p) || isLate(p) || apptDay(p) === todayISO())).sort(workOrder);
  return head('Bonjour Mehmet', 'Qui contacter aujourd’hui, et pourquoi.', '<a class="btn primary" href="#appel">Démarrer le mode appel</a>') +
  `<div class="stats">${card('Prospects',s.total,{})}${card('Actifs',s.active,{status:'active'})}${card('Chauds',s.hot,{temp:'Chaud',status:'active'},'hot')}${card('Tièdes',s.warm,{temp:'Tiède',status:'active'},'warm')}${card('Froids',s.cold,{temp:'Froid',status:'active'},'cold')}
  ${card('Relances du jour',s.today,{due:'today'})}${card('En retard',s.late,{due:'late'},'hot')}${card('Rendez-vous programmés',s.appts,{due:'appt'})}${card('Closés',s.closed,{status:'Closé'},'ok')}${card('Pas qualifiés',s.unqualified,{status:'Pas qualifié'})}${card('À ne plus contacter',s.noContact,{status:NO_CONTACT})}
  <div class="stat"><span>CA encaissé renseigné</span><strong>${s.cash.toLocaleString('fr-FR')} €</strong></div>
  <div class="stat"><span>Taux de closing</span><strong>${s.rate === null ? '—' : s.rate + ' %'}</strong><small>${s.closed} closés sur ${s.treated} dossiers ayant une issue (closé, pas qualifié, plus intéressé, rendez-vous réalisé, en réflexion, reporté, closé ailleurs)</small></div></div>
  ${s.late > 30 ? `<p class="alert">${s.late} relances sont en retard. <a href="#donnees">Étale-les sur les prochaines semaines</a> pour retrouver une liste du jour réaliste.</p>` : ''}
  <section class="card"><h2>Mes actions prioritaires aujourd’hui</h2>${todo.slice(0,12).map(row).join('') || '<p class="empty">Rien à échéance aujourd’hui.</p>'}${todo.length>12?`<button class="btn" data-filter='{"due":"todo"}'>Voir les ${todo.length}</button>`:''}</section>`;
}

export function prospects(db, f, page){
  const all = filtered(db, f), per = 40, max = Math.max(1, Math.ceil(all.length/per)), p = Math.min(page, max);
  const sel = (key, label, values) => `<select data-f="${key}" aria-label="${label}"><option value="">${label}</option>${values.map(([v,l]) => `<option value="${h(v)}"${f[key]===v?' selected':''}>${h(l)}</option>`).join('')}</select>`;
  const same = v => v.map(x => [x,x]);
  return head('Base prospects', `${all.length} résultat(s)`, '<button class="btn" data-act="reset">Réinitialiser les filtres</button>') +
  `<div class="filters"><input id="q" data-f="q" type="search" placeholder="Nom, note, numéro…" value="${h(f.q)}">${sel('temp','Température',same(TEMPS))}${sel('status','Statut',[['active','Actifs'],...same(STATUSES)])}${sel('closer','Ancienne closer',same([...new Set(db.prospects.map(x=>x.source.closer).filter(Boolean))]))}${sel('due','Échéance',Object.entries(DUE))}${sel('prio','Priorité',same(PRIOS))}<select data-f="sort" aria-label="Tri">${[['work','Ordre de travail'],['date','Date'],['name','Nom']].map(([v,l])=>`<option value="${v}"${f.sort===v?' selected':''}>Tri : ${l}</option>`).join('')}</select></div>
  <section class="card">${all.slice((p-1)*per, p*per).map(row).join('') || '<p class="empty">Aucun résultat.</p>'}<div class="row between"><button class="btn" data-page="-1" ${p===1?'disabled':''}>Précédent</button><span>Page ${p} / ${max}</span><button class="btn" data-page="1" ${p===max?'disabled':''}>Suivant</button></div></section>`;
}

const COLUMNS = [['À vérifier',['À vérifier']],['À contacter',['À relancer','À rappeler','Pas de réponse']],['En suivi',['En attente','En réflexion','Projet reporté']],['Rendez-vous fixé',['Rendez-vous fixé']],['Rendez-vous réalisé',['Rendez-vous réalisé']],['Closé',['Closé']],['Terminés',['Pas qualifié','Plus intéressé','Ne veut plus être contacté','Déjà closé par un autre entrepreneur']]];
export function pipeline(db){
  return head('Pipeline', 'Glisse une carte, ou change son statut avec le menu.') + `<div class="kanban">${COLUMNS.map(([name, ss]) => {
    const rs = db.prospects.filter(p => ss.includes(p.suivi.status)).sort(workOrder);
    return `<div class="column" data-drop="${h(ss[0])}"><h3>${name} <span>${rs.length}</span></h3><div class="cards">${rs.map(p => `<article class="kcard t-${tone(p)}" draggable="true" data-id="${h(p.id)}"><a href="#fiche/${encodeURIComponent(p.id)}"><strong>${h(p.source.name)}</strong></a><div>${tags(p)}</div><small>${dateLabel(p)}</small><select data-set="status" data-id="${h(p.id)}" aria-label="Statut de ${h(p.source.name)}">${options(STATUSES,p.suivi.status)}</select></article>`).join('')}</div></div>`;}).join('')}</div>`;
}

export function agenda(db, cal){
  const t = todayISO(), [y,m,d] = cal.day.split('-').map(Number), base = new Date(y,m-1,d);
  let days;
  if (cal.mode === 'jour') days = [cal.day];
  else if (cal.mode === 'semaine'){ const start = addDays(cal.day, -((base.getDay()+6)%7)); days = Array.from({length:7},(_,i)=>addDays(start,i)); }
  else { const first = new Date(y,m-1,1), start = addDays(`${y}-${String(m).padStart(2,'0')}-01`, -((first.getDay()+6)%7)); days = Array.from({length:42},(_,i)=>addDays(start,i)); }
  const events = day => db.prospects.filter(isActive).flatMap(p => [...(apptDay(p)===day?[['rdv',p]]:[]), ...(p.suivi.nextDate===day?[[day<t?'retard':day===t?'jour':'futur',p]]:[])]);
  const label = {rdv:'Rendez-vous confirmé',retard:'En retard',jour:'Du jour',futur:'À venir'};
  const cell = day => { const ev = events(day), limit = cal.mode==='mois'?3:200;
    return `<div class="day ${day===t?'now':''} ${cal.mode==='mois'&&Number(day.slice(5,7))!==m?'out':''}"><button data-day="${day}">${fmtDate(day).slice(0,5)}${ev.length?` <b>${ev.length}</b>`:''}</button>${ev.slice(0,limit).map(([k,p]) => `<a class="ev ${k}" href="#fiche/${encodeURIComponent(p.id)}" title="${label[k]}"><small>${label[k]}</small>${h(p.source.name)}${k==='rdv'?' · '+h(p.suivi.appointment.slice(11)):''}</a>`).join('')}${ev.length>limit?`<small>+${ev.length-limit}</small>`:''}</div>`; };
  const late = db.prospects.filter(p=>isLate(p)).sort(workOrder), none = db.prospects.filter(p=>isActive(p)&&!p.suivi.nextDate&&!p.suivi.appointment).sort(workOrder);
  return head('Agenda', 'Rappels internes uniquement : rien n’est envoyé.', ['jour','semaine','mois'].map(x=>`<button class="btn ${cal.mode===x?'primary':''}" data-cal="${x}">${x[0].toUpperCase()+x.slice(1)}</button>`).join('')) +
  `<div class="row"><button class="btn" data-shift="-1">‹</button><button class="btn" data-day="${t}">Aujourd’hui</button><button class="btn" data-shift="1">›</button><strong>${cal.mode==='mois'?base.toLocaleDateString('fr-FR',{month:'long',year:'numeric'}):base.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</strong></div>
  <div class="calendar ${cal.mode}">${days.map(cell).join('')}</div>
  <details class="card"><summary><h2>Relances en retard (${late.length})</h2></summary>${late.map(row).join('')}</details>
  <details class="card"><summary><h2>Sans prochaine action (${none.length})</h2></summary>${none.map(row).join('')}</details>`;
}

export function activity(db){
  const name = new Map(db.prospects.map(p=>[p.id,p.source.name]));
  const items = [...db.activity].sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,300);
  return head('Historique d’activité', 'Tes actions confirmées.') + `<section class="card">${items.map(a=>`<div class="log"><time>${h(stamp(a.at))}</time><div><strong>${h(a.type)}</strong> · <a href="#fiche/${encodeURIComponent(a.prospectId)}">${h(name.get(a.prospectId)||a.prospectId)}</a><p>${h(a.comment)}</p></div></div>`).join('')||'<p class="empty">Aucune action enregistrée.</p>'}</section>`;
}
export const stamp = v => { const d = new Date(v); return isNaN(d) || !/^\d{4}-/.test(v) ? (v||'Date inconnue') : d.toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}); };
export {badge, spreadPlan};
