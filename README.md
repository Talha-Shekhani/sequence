# Sequence — online multiplayer (React + Vite + Firebase)

Classic Sequence board game for 2–4 players, with real-time multiplayer and
persistent player stats backed by **Cloud Firestore**.

## What Firebase powers

- **Accounts** — sign up / sign in (stored in the `users` collection).
- **Live lobby + game** — lobby and game state sync across devices in real time
  (`lobbies/main`, `games/current`) via Firestore `onSnapshot` listeners.
- **Stats & history** — each finished game increments every player's
  wins/losses/gamesPlayed and writes a record to the `matches` collection.
  The end-of-game dashboard reads these live.

## Firebase setup (one-time)

1. Create a project at <https://console.firebase.google.com> and add a **Web app**.
2. Paste its `firebaseConfig` into [`src/firebase.js`](src/firebase.js)
   (already done if you see your `projectId` there), or set the `VITE_FIREBASE_*`
   env vars in a `.env` file — env vars win.
3. In the console, create a **Cloud Firestore** database.
4. Apply the security rules in [`firestore.rules`](firestore.rules)
   (Firestore → Rules → paste → Publish). These are intentionally **open** because
   the app uses Firestore-backed accounts rather than Firebase Auth — fine for a
   demo, not for production. See the file header for the production note.

No composite indexes are needed; the leaderboard / recent-games queries use
single-field ordering only.

## Run

```bash
npm install
npm run dev      # local dev
npm run build    # production build
```

## Notes / caveats

- Passwords are stored in plaintext in Firestore (matching the original demo
  design). For a real deployment, switch to Firebase Auth or hash passwords.
- One shared lobby/game at a time (`lobbies/main`, `games/current`).
