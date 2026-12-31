// Petits composants d'affichage. Toute donnée importée passe par h().
import {tone, tempTone, priority, fmtDate, isLate, isActive, NO_CONTACT} from './model.js';
import {validPhone, validEmail, intlPhone} from './data.js';
export const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const known = v => v && String(v).trim() && !/^(non renseigné|voir ghl|non dite?\.?)$/i.test(String(v).trim()) ? h(v) : '<span class="missing">Non renseigné</span>';
export const badge = (text, t) => `<span class="badge b-${t}">${h(text)}</span>`;
export const tags = p => `${badge(p.suivi.temperature, tempTone(p.suivi.temperature))} ${badge(p.suivi.status, tone(p))} <span class="prio" title="${h(priority(p).why)}">${priority(p).level}</span>`;
export const options = (values, current) => [...new Set([...values, ...(current ? [current] : [])])].map(v => `<option${v === current ? ' selected' : ''}>${h(v)}</option>`).join('');
export const dateLabel = p => !isActive(p) ? '—' : p.suivi.nextDate ? `<span class="${isLate(p)?'late':''}">${fmtDate(p.suivi.nextDate)}${isLate(p)?' · en retard':''}</span>` : '<span class="missing">À planifier</span>';
export const head = (title, sub, actions = '') => `<header class="page-head"><div><h1>${h(title)}</h1><p>${h(sub)}</p></div><div class="row">${actions}</div></header>`;
export const row = p => `<a class="line t-${tone(p)}" href="#fiche/${encodeURIComponent(p.id)}"><span class="who"><strong>${h(p.source.name)}</strong><small>${h(p.strategy.summary || p.source.comment || '')}</small></span><span class="meta">${tags(p)}</span><span class="when">${dateLabel(p)}</span></a>`;
export function contacts(p){
  if (p.suivi.status === NO_CONTACT) return '<p class="alert">Cette personne ne veut plus être contactée. Aucune relance.</p>';
  const tel = validPhone(p.suivi.phone || p.source.phone), mail = validEmail(p.suivi.email || p.source.email), wa = intlPhone(tel);
  return `<div class="row">${tel?`<a class="btn" href="tel:${h(tel)}">Appeler</a><a class="btn" href="sms:${h(tel)}">SMS</a>`:''}${wa?`<a class="btn" href="https://wa.me/${h(wa)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`:''}${mail?`<a class="btn" href="mailto:${h(mail)}">Email</a>`:''}${!tel&&!mail?'<span class="missing">Aucune coordonnée valide : chercher dans GHL.</span>':`<small>${h(tel)} ${h(mail)}</small>`}</div>`;
}
