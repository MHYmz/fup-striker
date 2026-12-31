import {STATUSES, TEMPS, PRIOS, CHANNELS, ACTIONS, priority, tone, fmtDate, classifyBrake, todayISO, addDays, NO_CONTACT, isActive} from '../model.js';
import {h, known, options, tags, contacts, head, badge} from '../ui.js';
import {fillScript} from '../script.js';
import {safeUrl} from '../data.js';
import {stamp} from './lists.js';

const kv = pairs => `<dl>${pairs.map(([k,v]) => `<dt>${k}</dt><dd>${known(v)}</dd>`).join('')}</dl>`;
const ul = a => Array.isArray(a) && a.length ? `<ul>${a.map(x => `<li>${h(x)}</li>`).join('')}</ul>` : '<p class="missing">Non renseigné</p>';
const link = (u, label) => safeUrl(u) ? `<a href="${h(safeUrl(u))}" target="_blank" rel="noopener noreferrer">${h(label)}</a>` : '';
const sec = (n, id, title, body, open = true) => `<details class="card" id="s${id}" ${open?'open':''}><summary><h2>${n}. ${title}</h2></summary>${body}</details>`;
const set = (p, key, values) => `<select data-set="${key}" data-id="${h(p.id)}">${options(values, p.suivi[key])}</select>`;
const input = (p, key, type, value = p.suivi[key]) => `<input type="${type}" data-set="${key}" data-id="${h(p.id)}" value="${h(value)}">`;

export function tracking(p){
  return `<div class="grid"><label>Statut${set(p,'status',STATUSES)}</label><label>Température${set(p,'temperature',TEMPS)}</label><label>Priorité${set(p,'priority',PRIOS)}<small>${h(priority(p).level)} : ${h(priority(p).why)}</small></label><label>Paiement vérifié (GHL / Stripe)${set(p,'check',['Non vérifié','Validé','À clarifier'])}</label></div>`;
}
export function scheduler(p){
  if (!isActive(p)) return '<p class="missing">Dossier terminé : aucune relance programmée.</p>';
  const rdv = p.suivi.appointment;
  return `<div class="grid"><label>Prochaine relance${input(p,'nextDate','date')}</label><label>Canal${set(p,'channel',CHANNELS)}</label><label>Rendez-vous confirmé${input(p,'appointment','datetime-local',rdv.replace(' ','T'))}</label><label>Engagement pris${input(p,'commitment','text')}</label></div>
  <div class="row">${[['Demain',1],['+3 j',3],['+7 j',7],['+14 j',14],['+30 j',30]].map(([l,n]) => `<button class="btn" data-plan="${n}" data-id="${h(p.id)}">${l}</button>`).join('')}<small>Autre date : champ « Prochaine relance ».</small></div>`;
}
export function noteForm(db, p){
  const d = db.drafts[p.id] || {};
  const f = (k, label, tag='input', type='text') => `<label>${label}${tag==='textarea'?`<textarea data-draft="${k}" data-id="${h(p.id)}" rows="3">${h(d[k]||'')}</textarea>`:`<input type="${type}" data-draft="${k}" data-id="${h(p.id)}" value="${h(d[k]||'')}">`}</label>`;
  const notes = db.notes.filter(n => n.prospectId === p.id).reverse();
  return `<div class="noteform">${f('summary','Résumé de l’échange','textarea')}<div class="grid"><label>Canal<select data-draft="channel" data-id="${h(p.id)}">${options(CHANNELS,d.channel||p.suivi.channel)}</select></label>${f('info','Nouvelle information')}${f('brake','Frein actuel')}${f('commitment','Engagement')}${f('nextAction','Prochaine action')}${f('nextDate','Prochaine échéance','input','date')}</div><button class="btn primary" data-note="${h(p.id)}">Ajouter la note</button></div>
  ${notes.map(n => `<div class="note mine"><small>Ma note · ${h(stamp(n.at))} · ${h(n.channel)}</small><p>${h(n.summary)}</p>${[['Nouveau',n.info],['Frein actuel',n.brake],['Engagement',n.commitment],['Prochaine action',n.nextAction],['Échéance',n.nextDate&&fmtDate(n.nextDate)]].filter(x=>x[1]).map(([k,v])=>`<p><b>${k} :</b> ${h(v)}</p>`).join('')}</div>`).join('')}`;
}
export function plan(p){
  const s = p.strategy, steps = [];
  if (p.suivi.status === NO_CONTACT) return '<p class="alert">Aucune action : ne pas solliciter.</p>';
  if (p.suivi.check !== 'Validé') steps.push('Vérifier dans GHL et Stripe qu’aucun paiement n’a eu lieu.');
  if (p.source.links?.length) steps.push('Réécouter la fin du dernier appel Fathom.');
  steps.push(`Prendre contact par ${p.suivi.channel}${['P3','P4'].includes(p.suivi.priority)?' (message d’abord, appel si réponse)':''}.`);
  if (s.nextStep) steps.push(s.nextStep);
  steps.push('Noter la réponse, mettre à jour le statut et fixer l’échéance.');
  return `<ol>${steps.map(x=>`<li>${h(x)}</li>`).join('')}</ol>`;
}
export function strategy(p, editable = false){
  const s = p.strategy;
  if (!s.summary) return '<p>Informations insuffisantes : mener une découverte (situation actuelle, projet, frein, échéance) avant toute proposition.</p>';
  const item = (k, label) => `<div><h4>${label}</h4><p>${known(s[k])}</p></div>`;
  return `<p class="hyp">Recommandation commerciale établie à partir du dossier : hypothèses à vérifier.</p>${item('problem','Problématique à clarifier')}${item('objective','Objectif de la reprise')}${item('angle','Angle de relance')}<h4>Questions à poser</h4>${ul(s.questions)}${item('warning','Point de vigilance')}${item('nextStep','Prochaine étape')}${item('indicator','À requalifier si')}<h4>Canal conseillé</h4><p>${known(p.suivi.channel)}</p>
  ${editable?`<details><summary>Personnaliser cette stratégie</summary>${['angle','objective','warning','nextStep'].map(k=>`<label>${{angle:'Angle',objective:'Objectif',warning:'Vigilance',nextStep:'Prochaine étape'}[k]}<textarea data-strategy="${k}" data-id="${h(p.id)}">${h(s[k])}</textarea></label>`).join('')}</details>`:''}`;
}
export function historyBlock(p){
  const events = p.source.history || [];
  if (!events.length) return `<p>${known(p.source.comment)}</p><p><b>Dernier appel :</b> ${fmtDate(p.source.lastCall)}</p>`;
  return events.map(e => `<div class="note old"><small>${fmtDate(e.date)} · heure ${e.time?h(e.time):'non renseignée'} · ${h(e.who||p.source.closer)} · ${h(e.channel||'Appel')} · ${h(e.kind||'Échange')}</small>
    ${[['Résumé',e.summary],['Résultat',e.result],['Proposition présentée',e.offer],['Engagement',e.commitment],['Objections',e.objections],['Questions posées',e.questions]].filter(x=>x[1]&&String(x[1]).length).map(([k,v])=>`<p><b>${k} :</b> ${h(Array.isArray(v)?v.join(' / '):v)}</p>`).join('')}
    <p class="src">Source : ${h(e.source||'dossier')} ${link(e.link,'· écouter l’appel')}</p></div>`).join('');
}
export function actionsBlock(db, p){
  const items = db.activity.filter(a => a.prospectId === p.id).slice().reverse();
  const buttons = p.suivi.status === NO_CONTACT ? '' : `<input id="actComment" placeholder="Commentaire (facultatif)"><div class="row">${ACTIONS.map(a=>`<button class="btn" data-log="${h(a)}" data-id="${h(p.id)}">${a}</button>`).join('')}</div><small>Une action n’est enregistrée que si tu la confirmes ici.</small>`;
  return buttons + items.map(a=>`<div class="log"><time>${h(stamp(a.at))}</time><div><strong>${h(a.type)}</strong><p>${h(a.comment)}</p></div></div>`).join('');
}

export function fiche(db, p){
  const s = p.source, d = s.dossier || {};
  const brakes = classifyBrake(s.objection);
  return head(s.name, `${p.id} · ${s.closer || 'Closer non renseignée'} · dernier appel ${fmtDate(s.lastCall)}`, `<a class="btn" href="#prospects">Retour</a><a class="btn primary" href="#appel/${encodeURIComponent(p.id)}">Mode appel</a>`) +
  `<div class="band t-${tone(p)}">${tags(p)}</div>
  ${(s.alerts||[]).map(a=>`<p class="alert">${h(a)}</p>`).join('')}
  <nav class="anchors">${['Coordonnées','Résumé','Échanges','Projet','Freins','Stratégie','Plan','Notes','Échéance','Engagements','Mes actions','Sources'].map((n,i)=>`<button data-anchor="s${i+1}">${n}</button>`).join('')}</nav>
  ${sec(1,1,'Informations et coordonnées', contacts(p) + `<div class="grid"><label>Téléphone${input(p,'phone','tel',p.suivi.phone||s.phone)}</label><label>Email${input(p,'email','email',p.suivi.email||s.email)}</label><label>CA encaissé (€)${input(p,'amount','text')}</label></div>` + kv([['Ancienne closer',s.closer],['Source du dossier',s.origin],['Pages du PDF',s.pages||s.page],['Température initiale',s.temperature]]) + (p.strategy.tempSuggestion?`<p class="hyp">Reclassement suggéré : ${badge(p.strategy.tempSuggestion.value,'grey')} ${h(p.strategy.tempSuggestion.why)}</p>`:''))}
  ${sec(2,2,'Résumé décisionnel', `<p class="lead">${known(p.strategy.summary || s.comment)}</p>` + tracking(p))}
  ${sec(3,3,'Historique des échanges', historyBlock(p) + (d.full ? `<details class="full"><summary>Texte complet du dossier (pages ${h(s.pages||s.page)})</summary><pre>${h(d.full)}</pre></details>` : ''))}
  ${sec(4,4,'Analyse du projet', `<h4>Faits documentés</h4>${kv([['Situation et avancement',d.profile],['Objectifs',s.goal],['Offre présentée',s.offer]])}<h4>Situation</h4>${ul(d.situation)}<h4>Difficultés</h4>${ul(d.pains)}<h4>Motivations</h4>${ul(d.wants)}<h4>Peurs et contraintes exprimées</h4>${ul(d.fears)}<h4>Réponses au formulaire</h4>${ul(d.form)}<h4>Ce qui l’a fait accrocher</h4>${ul(d.hooks)}`, false)}
  ${sec(5,5,'Freins et objections historiques', `<p>${brakes.map(b=>badge(b,'grey')).join(' ')} <small>Classement automatique par mots-clés, à vérifier. Aucun frein n’est présumé toujours valable.</small></p><p>${known(s.objection)}</p><h4>Objections relevées</h4>${ul(d.objections)}<h4>Pourquoi pas de suite</h4>${ul(d.why)}`)}
  ${sec(6,6,'Stratégie de relance personnalisée', strategy(p,true) + `<details><summary>Script d’appel personnalisé</summary>${scriptBlock(p)}</details>`)}
  ${sec(7,7,'Plan d’action recommandé', plan(p))}
  ${sec(8,8,'Notes de suivi', noteForm(db,p) + `<h4>Commentaires historiques (équipe précédente)</h4><div class="note old"><small>${h(s.closer)} · dossier</small><p>${known(s.comment)}</p></div>`)}
  ${sec(9,9,'Prochaine échéance', scheduler(p))}
  ${sec(10,10,'Rendez-vous et engagements', kv([['Rendez-vous confirmé',p.suivi.appointment],['Mon engagement en cours',p.suivi.commitment],['Engagement historique du prospect',s.promise]]))}
  ${sec(11,11,'Historique de mes actions', actionsBlock(db,p))}
  ${sec(12,12,'Sources documentaires', `<p>${(s.links||[]).map((u,i)=>link(u,`Appel Fathom ${i+1}`)).join(' · ')||'<span class="missing">Aucun lien</span>'}</p><h4>Offre telle que présentée</h4>${ul(d.offerDetail)}<h4>Notes d’analyse du dossier</h4>${ul(d.notes)}<h4>Angle historique du dossier</h4><p>${known(s.angle)}</p>`, false)}`;
}
export const scriptBlock = p => fillScript(p).map(([t,b]) => `<div class="step"><h4>${h(t)}</h4><p>${h(b)}</p></div>`).join('');

export function callMode(db, queue, index){
  const p = db.prospects.find(x => x.id === queue[index]);
  if (!p) return head('Mode appel','Aucun prospect à appeler dans la file.','<a class="btn" href="#prospects">Base prospects</a>');
  return head(p.source.name, `${index+1} / ${queue.length} · ${p.source.closer||'—'} · dernier appel ${fmtDate(p.source.lastCall)}`, `<button class="btn" data-call="-1" ${index===0?'disabled':''}>Précédent</button><button class="btn primary" data-call="1" ${index>=queue.length-1?'disabled':''}>Suivant</button>`) +
  `<div class="band t-${tone(p)}">${tags(p)} <a href="#fiche/${encodeURIComponent(p.id)}">Fiche complète</a></div>
  ${(p.source.alerts||[]).map(a=>`<p class="alert">${h(a)}</p>`).join('')}${p.suivi.check!=='Validé'?'<p class="alert">Paiement à vérifier dans GHL et Stripe avant d’appeler.</p>':''}
  ${contacts(p)}
  <div class="call"><div><section class="card"><h2>Résumé</h2><p class="lead">${known(p.strategy.summary||p.source.comment)}</p><p><b>Frein principal :</b> ${known(p.source.objection)}</p><p><b>Il avait annoncé :</b> ${known(p.source.promise)}</p></section>
  <section class="card"><h2>Stratégie et questions</h2>${strategy(p)}</section><section class="card"><h2>Script d’appel</h2>${scriptBlock(p)}</section></div>
  <aside><section class="card"><h2>Suivi</h2>${tracking(p)}${scheduler(p)}</section><section class="card"><h2>Notes</h2>${noteForm(db,p)}</section><section class="card"><h2>Confirmer une action</h2>${actionsBlock(db,p)}</section></aside></div>`;
}
export {addDays, todayISO};
