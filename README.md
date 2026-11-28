# nahamus.com

The home page for nahamus.com: a night sky with a small orbiting system in the middle.
Signed out, that's all there is. Signing in with the owner's Google account opens a board of
project links and their status.

The page is public, so the project list is not in it: it lives in Firestore (Firebase project
`nahamus-home`), and `firebase/firestore.rules` lets only the owner's account read or change it.

- `index.html` page and its Content-Security-Policy (this site's files, plus Google sign-in and Firestore)
- `style.css` background, aurora glow, wordmark, the board and its dialogs
- `main.js` stars and orbits on a canvas (a still frame when the visitor prefers reduced motion)
- `app.js` sign-in, the board, adding/editing projects, a one-time JSON import
- `firebase-config.js` the Firebase web config (public by design; access is set by the rules)
- `lib/firebase.js` the parts of the Firebase SDK the page uses, bundled so it's served from here
- `favicon.svg` the icon
- `firebase/` Firestore rules and the project they deploy to (not published)
- `tools/` builds `lib/firebase.js` (not published)

Published with GitHub Pages from `main`; `_config.yml` keeps `firebase/`, `tools/` and this
README off the site. Preview locally with `python -m http.server 8090` from this folder and open
http://localhost:8090/ (Google sign-in allows `localhost`).

## Updating

- Firebase SDK: `cd tools && npm install && npm run build`, then commit `lib/firebase.js`.
- Rules: `cd firebase && firebase deploy --only firestore:rules`.

Other sites on the domain each have their own subdomain, never a path under nahamus.com.
