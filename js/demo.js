// Données FICTIVES de démonstration.
import {addDays, todayISO} from './model.js';
export function demoInput(){
  const t = todayISO();
  return {records:[['DEMO-1','Alex Exemple','Chaud','P1','À relancer',-2,'Marie','Budget à clarifier.'],['DEMO-2','Camille Fictive','Tiède','P2','Rendez-vous fixé',1,'Sabrina','Disponible en soirée.'],
    ['DEMO-3','Dominique Test','Froid','P4','À vérifier',0,'Marie','Projet à moyen terme.'],['DEMO-4','Sacha Modèle','Chaud','P1','Closé',0,'Sabrina','Exemple de clôture.']]
    .map(([id,name,temperature,priority,status,d,closer,comment]) => ({id,name,temperature,priority,status,closer,comment,nextDate:status==='Closé'?'':addDays(t,d),
      appointment:status==='Rendez-vous fixé'?addDays(t,d)+' 18:00':'',phone:'+33 6 00 00 00 00',email:'exemple@example.com'}))};
}
