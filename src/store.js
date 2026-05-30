// Firestore-backed backend for accounts, live lobby/game, and stats/history.
// Session (which account is logged in on THIS device) stays in sessionStorage.
import { db } from './firebase';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc,
  collection, query, where, orderBy, limit, getDocs,
  onSnapshot, serverTimestamp, increment,
} from 'firebase/firestore';

const SESSION_KEY = 'seq_session';
const LOBBY_ID = 'main';
const GAME_ID = 'current';

const lobbyRef = () => doc(db, 'lobbies', LOBBY_ID);
const gameRef = () => doc(db, 'games', GAME_ID);
const userRef = (id) => doc(db, 'users', id);

// ---------- Session (device-local) ----------
export function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; }
}
export function saveSession(s) { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); }
export function clearSession() { sessionStorage.removeItem(SESSION_KEY); }

// ---------- Auth (Firestore-backed accounts) ----------
export async function signup(username, password, displayName) {
  const usernameLower = username.toLowerCase();
  const existing = await getDocs(query(collection(db, 'users'), where('usernameLower', '==', usernameLower)));
  if (!existing.empty) return { ok: false, error: 'Username already taken' };
  const id = `u_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const user = {
    id, username, usernameLower, password,
    displayName: displayName || username,
    wins: 0, losses: 0, gamesPlayed: 0,
    createdAt: serverTimestamp(),
  };
  await setDoc(userRef(id), user);
  const safe = { ...user, createdAt: Date.now() };
  saveSession(safe);
  return { ok: true, user: safe };
}

export async function login(username, password) {
  const usernameLower = username.toLowerCase();
  const snap = await getDocs(query(collection(db, 'users'), where('usernameLower', '==', usernameLower)));
  if (snap.empty) return { ok: false, error: 'Invalid username or password' };
  const user = snap.docs[0].data();
  if (user.password !== password) return { ok: false, error: 'Invalid username or password' };
  const safe = { ...user, createdAt: Date.now() };
  saveSession(safe);
  return { ok: true, user: safe };
}

export async function refreshUser(id) {
  const snap = await getDoc(userRef(id));
  return snap.exists() ? snap.data() : null;
}

export function subscribeUser(id, cb) {
  return onSnapshot(userRef(id), (snap) => cb(snap.exists() ? snap.data() : null));
}

// ---------- Lobby ----------
export async function getLobby() {
  const snap = await getDoc(lobbyRef());
  return snap.exists() ? snap.data() : null;
}
export function subscribeLobby(cb) {
  return onSnapshot(lobbyRef(), (snap) => cb(snap.exists() ? snap.data() : null));
}
export async function saveLobby(l) { await setDoc(lobbyRef(), l); }
export async function clearLobby() { await deleteDoc(lobbyRef()).catch(() => {}); }

const COLORS = ['#4488ff', '#30c060', '#e84040', '#a060e0'];

export async function joinLobby(user) {
  let lobby = (await getLobby()) || { players: [], startedAt: null, gameId: null };
  if (lobby.startedAt) return { ok: false, error: 'Game already in progress' };
  if (lobby.players.find((p) => p.id === user.id)) {
    await saveLobby(lobby);
    return { ok: true, lobby };
  }
  if (lobby.players.length >= 4) return { ok: false, error: 'Lobby is full (4/4)' };
  lobby.players.push({
    id: user.id, displayName: user.displayName,
    color: COLORS[lobby.players.length], slot: lobby.players.length,
  });
  await saveLobby(lobby);
  return { ok: true, lobby };
}

export async function leaveLobby(userId) {
  const lobby = await getLobby();
  if (!lobby) return;
  lobby.players = lobby.players.filter((p) => p.id !== userId);
  lobby.players.forEach((p, i) => { p.slot = i; });
  await saveLobby(lobby);
}

export async function startGame(lobby, initFn) {
  const names = lobby.players.map((p) => p.displayName);
  const gs = initFn(names);
  gs.lobbyPlayers = lobby.players;
  gs.recorded = false;
  gs.startedAt = Date.now();
  await saveGameState(gs);
  lobby.startedAt = Date.now();
  lobby.gameId = GAME_ID;
  await saveLobby(lobby);
  return gs;
}

// ---------- Live game state ----------
export async function getGameState() {
  const snap = await getDoc(gameRef());
  return snap.exists() ? snap.data() : null;
}
export function subscribeGame(cb) {
  return onSnapshot(gameRef(), (snap) => cb(snap.exists() ? snap.data() : null));
}
export async function saveGameState(g) {
  // Firestore rejects nested arrays; encode the 10x10 chip grid as flat rows.
  await setDoc(gameRef(), serializeGame(g));
}
export async function clearGameState() { await deleteDoc(gameRef()).catch(() => {}); }

// Firestore does not allow arrays-of-arrays. Encode 2D structures as strings.
function serializeGame(g) {
  return {
    ...g,
    chips: g.chips.map((row) => row.join(',')),
    hands: g.hands.map((h) => h.join(',')),
    sequences: g.sequences.map((s) => ({ team: s.team, key: s.key, cells: s.cells.map((c) => c.join(',')) })),
  };
}
export function deserializeGame(g) {
  if (!g) return g;
  return {
    ...g,
    chips: g.chips.map((row) => row.split(',').map(Number)),
    hands: g.hands.map((h) => (h === '' ? [] : h.split(','))),
    sequences: (g.sequences || []).map((s) => ({ team: s.team, key: s.key, cells: s.cells.map((c) => c.split(',').map(Number)) })),
  };
}

// ---------- Stats & match history ----------
// Records a finished game once: increments each player's W/L and writes a match doc.
export async function recordMatchResult(game) {
  if (game.recorded || game.winner === null || game.winner === undefined) return;
  const players = (game.lobbyPlayers || []).map((p, i) => ({
    id: p.id, displayName: p.displayName, slot: i,
    team: i % 2 === 0 ? 0 : 1,
    won: (i % 2 === 0 ? 0 : 1) === game.winner,
  }));

  const matchId = `m_${game.startedAt || Date.now()}`;
  await setDoc(doc(db, 'matches', matchId), {
    id: matchId,
    winnerTeam: game.winner,
    teamSeqs: game.teamSeqs,
    players,
    playerIds: players.map((p) => p.id),
    startedAt: game.startedAt || null,
    finishedAt: serverTimestamp(),
  });

  await Promise.all(players.map((p) =>
    updateDoc(userRef(p.id), {
      wins: increment(p.won ? 1 : 0),
      losses: increment(p.won ? 0 : 1),
      gamesPlayed: increment(1),
    }).catch(() => {})
  ));

  // Mark the live game as recorded so we don't double-count.
  await updateDoc(gameRef(), { recorded: true }).catch(() => {});
}

export async function getRecentMatches(max = 10) {
  try {
    const snap = await getDocs(query(collection(db, 'matches'), orderBy('finishedAt', 'desc'), limit(max)));
    return snap.docs.map((d) => d.data());
  } catch { return []; }
}

export async function getLeaderboard(max = 10) {
  try {
    const snap = await getDocs(query(collection(db, 'users'), orderBy('wins', 'desc'), limit(max)));
    return snap.docs.map((d) => d.data());
  } catch { return []; }
}
