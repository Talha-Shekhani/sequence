export const SUITS = ['♠','♥','♦','♣'];
export const RANKS = ['A','2','3','4','5','6','7','8','9','10','Q','K'];
export const RED_SUITS = ['♥','♦'];

export const TEAM_COLORS = ['#4488ff','#30c060','#e84040','#a060e0'];
export const TEAM_NAMES  = ['Blue Team','Green Team'];
export const TEAM_PAIRS  = ['P1 & P3','P2 & P4'];
export const WINS_NEEDED = 2;
export const HAND_SIZE   = 7;

export const PLAYER_COLORS = ['#4488ff','#30c060','#e84040','#a060e0'];

// Official Sequence board: 4 wild corners (W) + every non-Jack card exactly
// twice, so each card in hand has exactly two placement options. No Jacks on
// the board — Jacks are wild cards played from the hand.
export const BOARD_LAYOUT = [
  ['W','2♠','3♠','4♠','5♠','6♠','7♠','8♠','9♠','W'],
  ['6♣','5♣','4♣','3♣','2♣','A♥','K♥','Q♥','10♥','10♠'],
  ['7♣','A♠','2♦','3♦','4♦','5♦','6♦','7♦','9♥','Q♠'],
  ['8♣','K♠','6♣','5♣','4♣','3♣','2♣','8♦','8♥','K♠'],
  ['9♣','Q♠','7♣','6♥','5♥','4♥','A♥','9♦','7♥','A♠'],
  ['10♣','10♠','8♣','7♥','2♥','3♥','K♥','10♦','6♥','2♦'],
  ['Q♣','9♠','9♣','8♥','9♥','10♥','Q♥','Q♦','5♥','3♦'],
  ['K♣','8♠','10♣','Q♣','K♣','A♣','A♦','K♦','4♥','4♦'],
  ['A♣','7♠','6♠','5♠','4♠','3♠','2♠','2♥','3♥','5♦'],
  ['W','A♦','K♦','Q♦','10♦','9♦','8♦','7♦','6♦','W'],
];

export function makeDeck() {
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push(r+s);
  for (const s of SUITS) for (const r of RANKS) d.push(r+s);
  for (let i = d.length-1; i > 0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [d[i],d[j]] = [d[j],d[i]];
  }
  return d;
}

export const isOneEyedJack = c => c==='J♠'||c==='J♥';
export const isTwoEyedJack = c => c==='J♦'||c==='J♣';
export const getTeam = pi => [0,2].includes(pi) ? 0 : 1;
export const cellMatches = (cell, card) => cell!=='W' && cell===card;
export const canRemoveChip = (r,c,seqs) => !seqs.some(s=>s.cells.some(([a,b])=>a===r&&b===c));

export function checkNewSequences(chips, existing) {
  const dirs = [[0,1],[1,0],[1,1],[1,-1]];
  const found = [];
  // Two sequences may share at most ONE chip. A candidate overlapping an
  // existing/already-found sequence (of the same team) by more than one cell
  // is illegal — this prevents a 6-in-a-row from counting as two sequences.
  const overlapsTooMuch = (cand, others) => others.some(s =>
    s.team===cand.team &&
    s.cells.filter(([a,b]) => cand.cells.some(([x,y])=>x===a&&y===b)).length > 1
  );
  for (let r=0;r<10;r++) for (let c=0;c<10;c++) {
    const team = chips[r][c];
    if (team<0) continue;
    for (const [dr,dc] of dirs) {
      const cells = [[r,c]];
      for (let k=1;k<5;k++) {
        const nr=r+dr*k, nc=c+dc*k;
        if (nr<0||nr>9||nc<0||nc>9) break;
        if (chips[nr][nc]===team||BOARD_LAYOUT[nr][nc]==='W') cells.push([nr,nc]);
        else break;
      }
      if (cells.length>=5) {
        const key = cells.map(([a,b])=>`${a},${b}`).sort().join('|');
        const cand = {team,cells,key};
        if (!existing.find(s=>s.key===key) && !found.find(s=>s.key===key)
            && !overlapsTooMuch(cand, existing) && !overlapsTooMuch(cand, found))
          found.push(cand);
      }
    }
  }
  return found;
}

export function initGameState(playerNames) {
  const deck = makeDeck();
  const hands = playerNames.map(()=>deck.splice(0,HAND_SIZE));
  const chips = Array.from({length:10},()=>Array(10).fill(-1));
  return { deck, hands, chips, sequences:[], teamSeqs:[0,0], currentPlayer:0, winner:null,
    log:[`Game started! ${playerNames[0]}'s turn.`], playerNames };
}
