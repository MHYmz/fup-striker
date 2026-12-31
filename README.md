# FUP STRIKER · HYGILAS Academy

Poste de pilotage des relances commerciales. Application statique, sans serveur, sans dépendance.

## Démarrer
- En ligne : GitHub Pages (workflow `.github/workflows/pages.yml`).
- En local : `npm start` puis http://localhost:8080
- Fichier unique : `npm run build:single` produit `dist/FUP_STRIKER.html`.

## Architecture
| Chemin | Rôle |
|---|---|
| `js/model.js` | statuts et leurs groupes, raisons, dates, priorités, statistiques, étalement |
| `js/data.js` | import, fusion, exclusions, doublons, CSV |
| `js/store.js` | IndexedDB, repli localStorage, migrations |
| `js/views/` | écrans |
| `js/app.js` | navigation et actions |

Choix : modules JavaScript natifs plutôt que React et Vite. Rien à compiler, rien à mettre à jour.

## Modèle de données (schéma 2)
`prospects[] = {id, source (historique, non modifié par le suivi), suivi, strategy}` ; `notes[]`, `activity[]`, `resources[]`, `exclusions[]`, `drafts`, `prefs`.
Les règles d'exclusion contiennent des noms : elles vivent dans le fichier de données, jamais dans le code.
Pour changer le schéma : incrémenter `SCHEMA` et ajouter la migration dans `store.js`.

## Tests
`npm test` (données fictives) et `npm run check` (aucune donnée personnelle suivie par git).

## Sécurité et limites
- Le stockage du navigateur n'est ni chiffré ni protégé par mot de passe.
- Aucune synchronisation entre appareils. Les sauvegardes JSON servent au transfert.
- Politique CSP sans connexion réseau (`connect-src 'none'`), aucune ressource externe.
- Les données importées sont échappées à l'affichage ; seuls les liens http(s) sont ouverts.

Voir [le guide d'importation et de sauvegarde](docs/GUIDE.md).
