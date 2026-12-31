# Flip7 Scorer

Compteur de scores et gestionnaire de joueurs pour le jeu de cartes **Flip 7**.

## Fonctionnalités

- Gestion des joueurs (1 à 18) et du score cible (200 par défaut).
- Saisie des points de chaque manche, avec l'option « Flip 7 » (+15 points).
- Classement en direct, détection du gagnant, annulation de la dernière manche.
- Animation de victoire (bandeau doré et confettis).
- Joueurs mémorisés : réutilise les joueurs des parties précédentes en un clic.
- Historique des parties enregistrées, avec le détail des manches et des totaux.

Toutes les données restent dans le navigateur (`localStorage`). Aucun serveur de données.

## Installer sur téléphone

L'application est une application web installable : elle s'ouvre hors ligne et depuis l'écran d'accueil.

- **Android (Chrome)** : ouvrir le site, puis menu ⋮ → « Installer l'application » (ou « Ajouter à l'écran d'accueil »).
- **iPhone (Safari)** : ouvrir le site, puis bouton Partager → « Sur l'écran d'accueil ».

Le service worker (`sw.js`) met en cache la page, les styles, le script et les icônes lors de la première visite.

## Lancer l'application

```bash
npm start
```

Puis ouvrir <http://127.0.0.1:5173>. Le port se change avec `node server.js 8080`.

## Captures

Écran de victoire :

![Écran de victoire](captures/capture-victoire.png)

Écran de préparation avec les joueurs mémorisés :

![Écran de préparation](captures/capture-preparation.png)

Parties enregistrées :

![Parties enregistrées](captures/capture-parties-enregistrees.png)

## Fichiers

- `index.html` : structure de la page.
- `style.css` : thème, mise en page et animations.
- `app.js` : logique du jeu, sauvegarde et archives.
- `server.js` : petit serveur statique Node, sans dépendance.
