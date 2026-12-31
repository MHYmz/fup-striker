// Petits composants d'affichage. Toute donnée importée passe par h().
import {groupOf, reasonOf, isActive, isLate, fmtDate, todayISO, addDays, apptDay} from './model.js';
export const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const known = v => v && String(v).trim() && !/^(non renseigné|voir ghl|non dite?\.?)$/i.test(String(v).trim()) ? h(v) : '<span class="missing">Non renseigné</span>';
export const options = (values, current) => [...new Set([...values, ...(current ? [current] : [])])].map(v => `<option${v === current ? ' selected' : ''}>${h(v)}</option>`).join('');
export const fiLink = id => `#fiche/${encodeURIComponent(id)}`;
export const initials = p => h(p.source.name.split(/\s+/).map(w => w[0]).slice(0,2).join('').toUpperCase());
export function dueText(p){
  if (!isActive(p)) return 'aucun rappel';
  const t = todayISO(), d = apptDay(p) >= t && apptDay(p) ? apptDay(p) : p.suivi.nextDate;
  if (!d) return 'à planifier';
  return d === t ? 'aujourd’hui' : d === addDays(t,1) ? 'demain' : isLate(p) ? `en retard (${fmtDate(d)})` : fmtDate(d);
}
export function card(p){
  const g = groupOf(p), r = reasonOf(p);
  return `<a class="pcard g-${g.key}" href="${fiLink(p.id)}"><strong>${h(p.source.name)}</strong><span class="st">${g.label} · ${h(p.suivi.temperature)}</span><span class="sum">${h(p.strategy.summary || p.source.comment || '')}</span><span class="due">${r ? h(r) + ' · ' : ''}Rappel : ${h(dueText(p))}</span></a>`;
}
export const head = (title, sub) => `<header class="head"><a class="mlogo" href="#accueil"><img src="assets/logo.png" alt="HYGILAS Academy"></a><div class="title"><h1>${h(title)}</h1><p>${h(sub)}</p></div><div class="tools"><input id="search" type="search" placeholder="Rechercher un prospect" aria-label="Rechercher un prospect"><a class="btn primary" href="#nouveau">+ Prospect</a></div></header>`;
