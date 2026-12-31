import {GROUPS, REASONS, TEMPS, PRIOS, CHANNELS, priority, groupOf, isActive, fmtDate, classifyBrake, NO_CONTACT} from '../model.js';
import {h, known, options, head, initials, dueText} from '../ui.js';
import {fillScript} from '../script.js';
import {safeUrl, validPhone, validEmail, intlPhone} from '../data.js';

export const stamp = v => { const d = new Date(v); return isNaN(d) || !/^\d{4}-/.test(v) ? (v||'Date inconnue') : d.toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}); };
const kv = pairs => `<dl>${pairs.map(([k,v]) => `<dt>${k}</dt><dd>${known(v)}</dd>`).join('')}</dl>`;
const ul = a => Array.isArray(a) && a.length ? `<ul>${a.map(x => `<li>${h(x)}</li>`).join('')}</ul>` : '<p class="missing">Non renseigné</p>';
const link = (u, label) => safeUrl(u) ? `<a href="${h(safeUrl(u))}" target="_blank" rel="noopener noreferrer">${h(label)}</a>` : '';
const input = (p, key, type, value = p.suivi[key]) => `<input type="${type}" data-set="${key}" data-id="${h(p.id)}" value="${h(value)}">`;
const pick = (p, key, value, label, on, cls = '') => `<button class="chip ${cls} ${on?'on':''}" data-pick="${key}" data-value="${h(value)}" data-id="${h(p.id)}">${h(label)}</button>`;

export function contacts(p){
  if (p.suivi.status === NO_CONTACT) return '<p class="notice">Ne veut plus être contacté. Aucune relance.</p>';
  const tel = validPhone(p.suivi.phone || p.source.phone), mail = validEmail(p.suivi.email || p.source.email), wa = intlPhone(tel);
  return `<div class="contacts">${tel?`<a class="btn primary" href="tel:${h(tel)}">Appeler</a>`:''}${wa?`<a class="btn primary" href="https://wa.me/${h(wa)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`:''}${tel?`<a class="btn primary" href="sms:${h(tel)}">SMS</a>`:''}${mail?`<a class="btn" href="mailto:${h(mail)}">Email</a>`:''}${!tel&&!mail?'<span class="missing">Aucune coordonnée : chercher dans GHL.</span>':''}</div>`;
}

function tracking(db, p){
  const g = groupOf(p), s = p.suivi, why = g.key === 'pasclose' || g.key === 'jamais';
  const reasons = g.key === 'jamais' ? [...REASONS.slice(0,-1), NO_CONTACT, 'Autre raison'] : REASONS;
  const current = s.status === NO_CONTACT ? NO_CONTACT : s.reason;
  const draft = db.drafts[p.id]?.summary || '';
  return `<section class="box"><h3>Statut</h3><div class="statuses">${GROUPS.map(x => `<button class="status g-${x.key} ${x.key===g.key?'on':''}" data-status="${x.key}" data-id="${h(p.id)}">${x.label}</button>`).join('')}</div>
  ${why ? `<h3>Pourquoi ?</h3><div class="chips">${reasons.map(r => pick(p,'reason',r,r,current===r)).join('')}</div>${s.reason==='Autre raison'&&s.status!==NO_CONTACT?`<label>Précise la raison${input(p,'reasonText','text')}</label>`:''}` : ''}
  <h3>Température</h3><div class="chips">${TEMPS.map(t => pick(p,'temperature',t,t,s.temperature===t)).join('')}</div>
  ${isActive(p) ? `<h3>Prochain rappel : <em>${h(dueText(p))}</em></h3><div class="chips">${[['Demain',1],['3 jours',3],['7 jours',7],['30 jours',30]].map(([l,n]) => `<button class="chip" data-plan="${n}" data-id="${h(p.id)}">${l}</button>`).join('')}</div>
  <div class="fields"><label>Autre date${input(p,'nextDate','date')}</label><label>Rendez-vous${input(p,'appointment','datetime-local',s.appointment.replace(' ','T'))}</label></div>
  <h3>Mon appel</h3><div class="chips"><button class="chip" data-log="Appel effectué" data-id="${h(p.id)}">Appel effectué</button><button class="chip" data-log="Appel sans réponse" data-id="${h(p.id)}">Sans réponse</button></div>` : ''}
  <label class="notelabel">Ma note<textarea data-draft="summary" data-id="${h(p.id)}" rows="4" placeholder="Ce qu’il t’a dit">${h(draft)}</textarea></label>
  <button class="btn primary wide" data-note="${h(p.id)}">Enregistrer la note</button></section>`;
}

function history(db, p){
  const notes = db.notes.filter(n => n.prospectId === p.id).slice().reverse();
  const events = p.source.history || [], actions = db.activity.filter(a => a.prospectId === p.id).slice().reverse();
  const mine = notes.map(n => `<div class="note mine"><small>Ma note · ${h(stamp(n.at))}</small><p>${h(n.summary)}</p>${[['Nouveau',n.info],['Frein actuel',n.brake],['Engagement',n.commitment],['Prochaine action',n.nextAction]].filter(x=>x[1]).map(([k,v])=>`<p><b>${k} :</b> ${h(v)}</p>`).join('')}</div>`).join('');
  const old = events.length ? events.map(e => `<div class="note"><small>${fmtDate(e.date)}${e.time?' · '+h(e.time):''} · ${h(e.who||p.source.closer)} · ${h(e.channel||'Appel')} · ${h(e.kind||'Échange')}</small>
    ${[['Résumé',e.summary],['Résultat',e.result],['Proposition présentée',e.offer],['Engagement',e.commitment],['Objections',e.objections],['Questions posées',e.questions]].filter(x=>x[1]&&String(x[1]).length).map(([k,v])=>`<p><b>${k} :</b> ${h(Array.isArray(v)?v.join(' / '):v)}</p>`).join('')}
    <p class="soft">${h(e.source||'dossier')} ${link(e.link,'· écouter l’appel')}</p></div>`).join('')
    : `<div class="note"><small>${fmtDate(p.source.lastCall)} · ${h(p.source.closer||'Équipe précédente')}</small><p>${known(p.source.comment)}</p></div>`;
  return `<section class="box"><h3>Historique des échanges</h3>${mine}${old}${actions.length?`<details><summary>Mes actions (${actions.length})</summary>${actions.map(a=>`<p class="log"><small>${h(stamp(a.at))}</small> <b>${h(a.type)}</b> ${h(a.comment)}</p>`).join('')}</details>`:''}</section>`;
}

function strategyBox(p){
  const s = p.strategy, d = p.source.dossier || {};
  if (p.suivi.status === NO_CONTACT) return '<section class="box"><h3>Stratégie</h3><p class="notice">Ne pas solliciter.</p></section>';
  const item = (k, label) => s[k] ? `<h4>${label}</h4><p>${h(s[k])}</p>` : '';
  return `<section class="box"><h3>Stratégie</h3>${p.suivi.check !== 'Validé' ? '<p class="notice">Vérifier le paiement dans GHL et Stripe avant d’appeler.</p>' : ''}
  <h4>Frein</h4><p>${known(p.source.objection)}</p>
  ${s.summary ? item('angle','Angle')+item('objective','Objectif')+item('problem','À clarifier')+(s.questions?.length?`<h4>Questions à poser</h4>${s.questions.map(q=>`<p class="question">${h(q)}</p>`).join('')}`:'')+item('warning','Vigilance')+item('nextStep','Prochaine étape')+item('indicator','À requalifier si')+'<p class="soft">Hypothèses établies à partir du dossier, à vérifier.</p>'
    : '<p>Informations insuffisantes : découvrir sa situation, son projet, son frein et son échéance.</p>'}
  <details><summary>Personnaliser</summary>${[['angle','Angle'],['objective','Objectif'],['warning','Vigilance'],['nextStep','Prochaine étape']].map(([k,l])=>`<label>${l}<textarea data-strategy="${k}" data-id="${h(p.id)}">${h(s[k])}</textarea></label>`).join('')}</details>
  ${d.objections?.length?`<details><summary>Objections relevées</summary>${ul(d.objections)}</details>`:''}</section>`;
}
export const scriptBlock = p => `<section class="box"><h3>Script d’appel</h3>${fillScript(p).map(([t,b]) => `<div class="step"><h4>${h(t)}</h4><p>${h(b)}</p></div>`).join('')}</section>`;

function dossier(p){
  const s = p.source, d = s.dossier || {};
  return `<div class="two"><section class="box"><h3>Coordonnées et suivi</h3><div class="fields"><label>Téléphone${input(p,'phone','tel',p.suivi.phone||s.phone)}</label><label>Email${input(p,'email','email',p.suivi.email||s.email)}</label><label>CA encaissé (€)${input(p,'amount','text')}</label>
  <label>Paiement vérifié<select data-set="check" data-id="${h(p.id)}">${options(['Non vérifié','Validé','À clarifier'],p.suivi.check)}</select></label><label>Canal<select data-set="channel" data-id="${h(p.id)}">${options(CHANNELS,p.suivi.channel)}</select></label><label>Priorité<select data-set="priority" data-id="${h(p.id)}">${options(PRIOS,p.suivi.priority)}</select></label><label>Mon engagement${input(p,'commitment','text')}</label></div>
  <p class="soft">Priorité ${h(priority(p).level)} : ${h(priority(p).why)}</p>${kv([['Ancienne closer',s.closer],['Dernier appel',s.lastCall&&fmtDate(s.lastCall)],['Offre présentée',s.offer],['Objectif',s.goal],['Engagement du prospect',s.promise],['Source',s.origin],['Pages du PDF',s.pages||s.page]])}
  <p>${(s.links||[]).map((u,i)=>link(u,`Appel Fathom ${i+1}`)).join(' · ')}</p></section>
  <section class="box"><h3>Analyse du projet</h3><p>${classifyBrake(s.objection).map(b=>`<span class="tag">${h(b)}</span>`).join(' ')}</p>${kv([['Situation et avancement',d.profile]])}${[['Situation',d.situation],['Difficultés',d.pains],['Motivations',d.wants],['Peurs et contraintes',d.fears],['Réponses au formulaire',d.form],['Ce qui l’a fait accrocher',d.hooks],['Pourquoi pas de suite',d.why],['Détail de l’offre',d.offerDetail],['Notes d’analyse',d.notes]].filter(x=>x[1]?.length).map(([k,v])=>`<h4>${k}</h4>${ul(v)}`).join('')}</section></div>
  ${d.full ? `<section class="box"><details class="full"><summary>Texte complet du dossier (pages ${h(s.pages||s.page)})</summary><pre>${h(d.full)}</pre></details></section>` : ''}`;
}

export const TABS = [['tout','Tout'],['suivi','Suivi'],['historique','Historique'],['strategie','Stratégie'],['script','Script'],['dossier','Dossier']];
export function fiche(db, p, tab, queue){
  const g = groupOf(p), i = queue.indexOf(p.id);
  const body = {tout:() => `<div class="three">${tracking(db,p)}${history(db,p)}${strategyBox(p)}</div>`, suivi:() => tracking(db,p), historique:() => history(db,p),
    strategie:() => strategyBox(p), script:() => scriptBlock(p), dossier:() => dossier(p)}[tab]();
  return head('Fiche prospect', 'Suivi, historique et stratégie') +
  `<div class="who g-${g.key}"><i>${initials(p)}</i><div><h2>${h(p.source.name)}</h2><p>${g.label} · ${h(p.suivi.temperature)}</p></div>${contacts(p)}</div>
  ${(p.source.alerts||[]).map(a=>`<p class="notice">${h(a)}</p>`).join('')}
  <div class="chips tabs">${TABS.map(([k,l]) => `<button class="chip ${k==='tout'?'desk':''} ${k===tab?'on':''}" data-tab="${k}">${l}</button>`).join('')}</div>
  ${body}
  <div class="pager"><button class="btn" data-go="${h(queue[i-1]||'')}" ${i>0?'':'disabled'}>Précédent</button><span>${i>=0?`${i+1} / ${queue.length}`:''}</span><button class="btn primary" data-go="${h(queue[i+1]||'')}" ${i>=0&&i<queue.length-1?'':'disabled'}>Prospect suivant</button></div>`;
}
