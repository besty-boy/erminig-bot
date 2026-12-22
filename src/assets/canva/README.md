# Visuels Canva

Les quatre PNG sont dans ce dossier. Le bot ne redessine rien par-dessus : les scores, les adversaires, les compositions et le nombre réel de membres restent dans le texte des embeds.

`visuel-3.png` contient déjà le nombre **3237**. C'est un élément du dessin, pas un compteur. Le nombre de membres du serveur est écrit à part dans l'embed de bienvenue.

| Fichier | Rôle | Où le bot l'affiche | Lien d'édition |
|---|---|---|---|
| `visuel-1.png` | Présentation / aide | `/help` | https://www.canva.com/d/2yM7mf0ci3B2WZY |
| `visuel-2.png` | Habillage générique | Infos, départ, suggestions, articles | https://www.canva.com/d/I2x8lqlQ7Bv2IjU |
| `visuel-3.png` | Bienvenue | Message d'arrivée | https://www.canva.com/d/dJaFA158Ua-jXLB |
| `visuel-4.png` | Jour de match | Annonces de match et homme du match | https://www.canva.com/d/T6qxcEeD9sdcBG6 |

Les chemins utilisés par le code sont `src/utils/canvaAssets.js` (`CANVA_VISUALS.*.file`) et `src/utils/brand.js` (`CANVA_SLOTS`).
