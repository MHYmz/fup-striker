import {GROUPS, stats, workOrder, isActive, isLate, isToday, apptDay, groupOf, todayISO, addDays, fmtDate, fold} from '../model.js';
import {h, head, card, initials, fiLink, dueText} from '../ui.js';

const callTypes = ['Appel effectué','Appel sans réponse'];
export function callsByDay(db, t = todayISO()){
  return Array.from({length:7}, (_, i) => { const day = addDays(t, i - 6);
    const n = db.activity.filter(a => callTypes.includes(a.type) && new Date(a.at).toDateString() === new Date(day + 'T12:00').toDateString()).length;
    return {day, n, label:['Di','Lu','Ma','Me','Je','Ve','Sa'][new Date(day + 'T12:00').getDay()]}; });
}
const dayOf = p => apptDay(p) >= todayISO() && apptDay(p) ? apptDay(p) : p.suivi.nextDate;
function barChart(days){
  const max = Math.max(1, ...days.map(d => d.n));
  return `<svg class="bars" viewBox="0 0 700 170" role="img" aria-label="Appels des 7 derniers jours">${days.map((d,i) => { const hgt = Math.round(d.n / max * 110) || 3, x = i * 100 + 8;
    return `<text x="${x+42}" y="${132-hgt}" text-anchor="middle">${d.n}</text><rect x="${x}" y="${140-hgt}" width="84" height="${hgt}" rx="7"/><text class="soft" x="${x+42}" y="162" text-anchor="middle">${d.label}</text>`; }).join('')}</svg>`;
}
function monthGrid(db){
  const t = todayISO(), [y,m] = t.split('-').map(Number), first = new Date(y, m-1, 1), blank = (first.getDay()+6) % 7, size = new Date(y, m, 0).getDate();
  const due = new Set(db.prospects.filter(isActive).map(dayOf).filter(Boolean));
  const cells = Array.from({length:size}, (_, i) => { const day = `${t.slice(0,8)}${String(i+1).padStart(2,'0')}`;
    return `<a href="#agenda/${day}" class="${due.has(day)?'due':''} ${day===t?'now':''}">${i+1}</a>`; });
  return `<div class="month"><h3>${first.toLocaleDateString('fr-FR',{month:'long',year:'numeric'})}</h3><div class="cal">${['L','M','M','J','V','S','D'].map(x=>`<b>${x}</b>`).join('')}${'<span></span>'.repeat(blank)}${cells.join('')}</div></div>`;
}
const kpi = (label, value, cls, href) => `<a class="kpi g-${cls}" href="${href}"><strong>${value}</strong><span>${label}</span></a>`;

export function home(db){
  const s = stats(db.prospects);
  const todo = db.prospects.filter(p => isActive(p) && (isToday(p) || isLate(p) || apptDay(p) === todayISO())).sort(workOrder);
  const hot = db.prospects.filter(p => isActive(p) && p.suivi.temperature === 'Chaud').sort(workOrder).slice(0,6);
  const calls = callsByDay(db);
  return head('Bonjour Mehmet', 'Qui relancer aujourd’hui') +
  `<div class="home"><div class="col">
    <div class="kpis">${kpi('À appeler', todo.length, 'relance', '#prospects/appeler')}${kpi('Chauds', s.hot, 'pasclose', '#prospects/chauds')}${kpi('RDV fixés', s.count.rdv, 'rdv', '#prospects/rdv')}${kpi('Closés', s.count.close, 'close', '#prospects/close')}</div>
    <h2>À appeler aujourd’hui</h2>
    <div class="cards">${todo.slice(0,6).map(card).join('') || '<p class="empty">Rien à échéance aujourd’hui.</p>'}</div>
    ${todo.length > 6 ? `<a class="btn wide" href="#prospects/appeler">Voir les ${todo.length}</a>` : ''}
    ${s.late > 30 ? `<p class="notice">${s.late} relances en retard. <a href="#reglages">Les étaler sur les prochaines semaines</a></p>` : ''}
    <section class="box"><h3>Mes appels des 7 derniers jours <em>${calls.reduce((n,d) => n + d.n, 0)} appels</em></h3>${barChart(calls)}</section>
  </div><div class="col">
    <section class="box">${monthGrid(db)}</section>
    <section class="box"><h3>Les plus chauds</h3>${hot.map(p => `<a class="hot g-${groupOf(p).key}" href="${fiLink(p.id)}"><i>${initials(p)}</i><span>${h(p.source.name)}</span><small>${groupOf(p).label}</small></a>`).join('') || '<p class="empty">Aucun prospect chaud.</p>'}</section>
  </div></div>`;
}

export const FILTERS = [['tous','Tous'],['appeler','À appeler'],['chauds','Chauds'], ...GROUPS.map(g => [g.key, g.label])];
export function filtered(db, filter, q){
  const needle = fold(q), notes = new Map();
  for (const n of db.notes) notes.set(n.prospectId, (notes.get(n.prospectId) || '') + ' ' + n.summary);
  const keep = {tous:p => groupOf(p).key !== 'jamais', appeler:p => isActive(p) && (isToday(p) || isLate(p) || apptDay(p) === todayISO()),
    chauds:p => isActive(p) && p.suivi.temperature === 'Chaud'}[filter] || (p => groupOf(p).key === filter);
  // Une recherche porte sur toutes les fiches, y compris celles qui ne passeront jamais.
  return db.prospects.filter(p => needle ? fold([p.source.name,p.suivi.phone||p.source.phone,p.suivi.email||p.source.email,p.source.comment,p.strategy.summary,notes.get(p.id)].join(' ')).includes(needle) : keep(p)).sort(workOrder);
}
export function prospects(db, filter, q, limit){
  const all = filtered(db, filter, q);
  return head('Mes prospects', `${all.length} fiche(s)`) +
  `<input id="q" class="msearch" type="search" placeholder="Rechercher un prospect" value="${h(q)}">
  <div class="chips">${FILTERS.map(([k,l]) => `<a class="chip ${!q&&k===filter?'on':''}" href="#prospects/${k}" data-clear="1">${l}</a>`).join('')}</div>
  <div class="cards">${all.slice(0,limit).map(card).join('') || '<p class="empty">Aucun prospect ici.</p>'}</div>
  ${all.length > limit ? `<button class="btn wide" data-act="more">Afficher la suite (${all.length - limit})</button>` : ''}`;
}

export function agenda(db, day){
  const t = todayISO(), list = db.prospects.filter(isActive).sort(workOrder);
  const col = (label, items) => `<section class="box"><h3>${label} <em>${items.length}</em></h3>${items.map(p => `<a class="mini g-${groupOf(p).key}" href="${fiLink(p.id)}"><strong>${h(p.source.name)}</strong><small>${groupOf(p).label} · ${h(dueText(p))}</small></a>`).join('') || '<p class="empty">Rien.</p>'}</section>`;
  if (day) return head('Agenda', fmtDate(day)) + `<p><a class="btn" href="#agenda">Retour à l’agenda</a></p><div class="agenda one">${col(fmtDate(day), list.filter(p => dayOf(p) === day))}</div>`;
  const groups = [['Aujourd’hui et retard', d => d && d <= t], ['Demain', d => d === addDays(t,1)], ['Cette semaine', d => d > addDays(t,1) && d <= addDays(t,7)], ['Plus tard', d => d > addDays(t,7)], ['Sans date', d => !d]];
  return head('Agenda', 'Mes rappels. Rien n’est envoyé automatiquement.') + `<div class="agenda">${groups.map(([l,f]) => col(l, list.filter(p => f(dayOf(p))))).join('')}</div>`;
}

const point = (a, r) => [150 + r * Math.sin(a), 150 - r * Math.cos(a)].map(n => n.toFixed(2)).join(' ');
function pie(count, total){
  let from = 0;
  return `<svg class="pie" viewBox="0 0 300 300" role="img" aria-label="Camembert des prospects par statut">${GROUPS.filter(g => count[g.key]).map(g => {
    const share = count[g.key] / total; if (share === 1) return `<circle cx="150" cy="150" r="140" fill="${g.color}"/>`;
    const a = from, b = from += share * Math.PI * 2;
    return `<path fill="${g.color}" d="M150 150 L${point(a,140)} A140 140 0 ${share > .5 ? 1 : 0} 1 ${point(b,140)} Z"/>`; }).join('')}</svg>`;
}
export function bilan(db){
  const s = stats(db.prospects), rs = Object.entries(s.reasons).sort((a,b) => b[1] - a[1]), max = Math.max(1, ...rs.map(r => r[1]));
  const box = (label, v, cls) => `<div class="kpi g-${cls}"><strong>${v}</strong><span>${label}</span></div>`;
  return head('Bilan', 'Mes résultats') +
  `<div class="kpis">${box('Taux de closing', s.rate === null ? '0 %' : s.rate + ' %', 'close')}${box('Closés', s.count.close, 'close')}${box('Pas closés', s.count.pasclose, 'pasclose')}${box('Ne passeront jamais', s.count.jamais, 'jamais')}</div>
  <div class="two"><section class="box"><h3>Qui a closé, qui n’a pas closé</h3>${pie(s.count, s.total || 1)}<div class="legend">${GROUPS.map(g => `<a class="g-${g.key}" href="#prospects/${g.key}"><i></i><span>${g.label}</span><strong>${s.count[g.key]}</strong></a>`).join('')}</div></section>
  <section class="box"><h3>Pourquoi ils n’ont pas closé</h3>${rs.map(([r,n]) => `<div class="why"><p><span>${h(r)}</span><strong>${n}</strong></p><svg viewBox="0 0 100 4" preserveAspectRatio="none"><rect class="track" width="100" height="4" rx="2"/><rect width="${Math.round(n/max*100)}" height="4" rx="2"/></svg></div>`).join('') || '<p class="empty">Aucune raison enregistrée.</p>'}
  <p class="soft">CA encaissé renseigné : ${s.cash.toLocaleString('fr-FR')} €</p></section></div>`;
}
