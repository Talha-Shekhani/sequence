import React,{useState,useEffect,useRef} from 'react';
import {saveGameState,subscribeGame,clearGameState,clearLobby,recordMatchResult,deserializeGame} from '../store';
import WinDashboard from './WinDashboard';
import {BOARD_LAYOUT,PLAYER_COLORS,TEAM_COLORS,TEAM_NAMES,WINS_NEEDED,
  isOneEyedJack,isTwoEyedJack,getTeam,cellMatches,canRemoveChip,checkNewSequences,makeDeck,RED_SUITS} from '../gameLogic';
import s from './GameScreen.module.css';

const nowMs=()=>Date.now();

function Cell({cellStr,chipTeam,isInSeq,highlight,onClick}){
  const isWild=cellStr==='W';
  const suit=isWild?'':cellStr.slice(-1);
  const rank=isWild?'':cellStr.slice(0,-1);
  const isRed=RED_SUITS.includes(suit);
  return(
    <div className={`${s.cell} ${isWild?s.wild:''} ${chipTeam>=0?s.taken:''} ${highlight?s.hl:''}`}
      style={highlight?{'--hl':highlight}:{}} onClick={onClick}>
      {isWild?<span className={s.star}>★</span>:<>
        <span className={s.suit} style={{color:isRed?'#e84040':'#c8c0e0'}}>{suit}</span>
        <span className={s.rank} style={{color:isRed?'#e84040':'#c8c0e0'}}>{rank}</span>
      </>}
      {chipTeam>=0&&<div className={`${s.chip} ${isInSeq?s.seqChip:''}`} style={{background:TEAM_COLORS[chipTeam]}}/>}
    </div>
  );
}

function PlayingCard({card,selected,disabled,onClick}){
  const suit=card.slice(-1);const rank=card.slice(0,-1);
  const isRed=RED_SUITS.includes(suit);
  const isOne=isOneEyedJack(card);const isTwo=isTwoEyedJack(card);
  return(
    <div className={`${s.card} ${selected?s.cardSel:''} ${disabled?s.cardDis:''} ${isRed?s.cardRed:s.cardBlk}`}
      onClick={disabled?undefined:onClick} title={isOne?'One-eyed Jack: remove opponent chip':isTwo?'Two-eyed Jack: place anywhere':`${rank}${suit}`}>
      <span className={s.cTop}>{rank}</span>
      <span className={s.cMid}>{suit}</span>
      <span className={s.cBot}>{rank}</span>
      {isOne&&<span className={s.jBadge} style={{background:'#e84040'}}>1J</span>}
      {isTwo&&<span className={s.jBadge} style={{background:'#30c060'}}>2J</span>}
    </div>
  );
}

export default function GameScreen({user,initialGame,lobby,onBackToLobby}){
  // Find my player slot. Each player only ever sees their OWN hand.
  const mySlot=lobby?.players?.findIndex(p=>p.id===user.id)??0;

  const [game,setGame]=useState(initialGame);
  const [selCard,setSelCard]=useState(null);
  const [selIdx,setSelIdx]=useState(-1);
  const [jackMode,setJackMode]=useState(null);
  const [turnDone,setTurnDone]=useState(false);

  const cp=game.currentPlayer;
  const isMyTurn=mySlot===cp;

  // We write our own moves locally; ignore the echo of our own save.
  const lastLocalSave=useRef(null);

  // Live sync from Firestore (real multiplayer across devices).
  useEffect(()=>{
    const unsub=subscribeGame((raw)=>{
      const gs=deserializeGame(raw);
      if(!gs) return;
      // Skip the snapshot caused by our own write.
      if(lastLocalSave.current && gs.currentPlayer===lastLocalSave.current.currentPlayer
        && gs.log?.[0]===lastLocalSave.current.log?.[0]) return;
      setGame(gs);
      setSelCard(null);setSelIdx(-1);setJackMode(null);setTurnDone(false);
    });
    return()=>unsub();
  },[]);

  function resetSel(){setSelCard(null);setSelIdx(-1);setJackMode(null);}

  function onCardClick(idx,card){
    if(game.winner!==null||!isMyTurn||turnDone) return;
    if(isOneEyedJack(card)){setJackMode('one');setSelCard(card);setSelIdx(idx);}
    else if(isTwoEyedJack(card)){setJackMode('two');setSelCard(card);setSelIdx(idx);}
    else{setJackMode(null);setSelCard(card);setSelIdx(idx);}
  }

  function onCellClick(r,c){
    if(game.winner!==null||!isMyTurn||turnDone) return;
    const cellStr=BOARD_LAYOUT[r][c];
    const currentTeam=getTeam(cp);
    const chipTeam=game.chips[r][c];
    if(jackMode==='two'){if(chipTeam>=0||cellStr==='W')return;doAction(r,c,'place');}
    else if(jackMode==='one'){if(chipTeam<0||chipTeam===currentTeam||!canRemoveChip(r,c,game.sequences))return;doAction(r,c,'remove');}
    else{if(!selCard||!cellMatches(cellStr,selCard)||chipTeam>=0)return;doAction(r,c,'place');}
  }

  function doAction(r,c,action){
    const currentTeam=getTeam(cp);
    const newChips=game.chips.map(row=>[...row]);
    if(action==='place')newChips[r][c]=currentTeam;
    else newChips[r][c]=-1;

    const newHands=game.hands.map(h=>[...h]);
    newHands[cp].splice(selIdx,1);
    let newDeck=[...game.deck];
    if(newDeck.length===0)newDeck=makeDeck();
    newHands[cp].push(newDeck.shift());

    const newSeqs=[...game.sequences];
    const found=checkNewSequences(newChips,newSeqs);
    for(const f of found)newSeqs.push(f);
    const newTeamSeqs=[...game.teamSeqs];
    for(const f of found)newTeamSeqs[f.team]++;

    const winner=newTeamSeqs.findIndex(v=>v>=WINS_NEEDED);
    const pName=game.playerNames[cp];
    const msg=action==='place'
      ?`${pName} placed chip at (${r+1},${c+1})${found.length?' — SEQUENCE!':''}`
      :`${pName} removed chip with 1-eyed Jack`;

    const newGame={...game,chips:newChips,hands:newHands,deck:newDeck,sequences:newSeqs,
      teamSeqs:newTeamSeqs,winner:winner>=0?winner:null,
      finishedAt:winner>=0?nowMs():(game.finishedAt||null),
      log:[msg,...(game.log||[]).slice(0,24)]};

    setGame(newGame);
    lastLocalSave.current=newGame;
    // Only the player who made the winning move records the result, so stats
    // are counted exactly once (other clients just receive the snapshot).
    saveGameState(newGame)
      .then(()=>{ if(newGame.winner!==null) return recordMatchResult(newGame); })
      .catch(e=>console.error(e));
    resetSel();
    setTurnDone(true);
  }

  function endTurn(){
    if(!turnDone)return;
    const next=(cp+1)%game.playerNames.length;
    const msg=`${game.playerNames[next]}'s turn.`;
    const newGame={...game,currentPlayer:next,log:[msg,...(game.log||[]).slice(0,24)]};
    setGame(newGame);
    lastLocalSave.current=newGame;
    saveGameState(newGame).catch(e=>console.error(e));
    resetSel();setTurnDone(false);
  }

  async function handleExitGame(){
    await clearGameState().catch(()=>{});
    await clearLobby().catch(()=>{});
    onBackToLobby();
  }

  function getStatusMsg(){
    if(game.winner!==null)return`${TEAM_NAMES[game.winner]} wins the game!`;
    if(!isMyTurn)return`Waiting for ${game.playerNames[cp]}'s move...`;
    if(turnDone)return'Chip placed — click End Turn to continue.';
    if(jackMode==='one')return'One-eyed Jack: click an opponent chip to remove it.';
    if(jackMode==='two')return'Two-eyed Jack: click any empty cell.';
    if(selCard)return`${selCard} selected — click a matching cell on the board.`;
    return`Your turn, ${user.displayName}! Select a card from your hand.`;
  }

  function getHighlight(r,c,cellStr){
    if(!selCard&&!jackMode)return null;
    const ct=game.chips[r][c];
    if(jackMode==='two'&&ct<0&&cellStr!=='W')return'#f0c040';
    if(jackMode==='one'&&ct>=0&&ct!==getTeam(cp)&&canRemoveChip(r,c,game.sequences))return'#e84040';
    if(!jackMode&&selCard&&ct<0&&cellStr===selCard)return PLAYER_COLORS[cp];
    return null;
  }

  const numPlayers=game.playerNames.length;
  const viewingHand=mySlot>=0?(game.hands[mySlot]||[]):[];
  const lobbyPlayers=lobby?.players||[];

  return(
    <div className={s.page}>
      <header className={s.header}>
        <div className={s.logo}><span className={s.logoSuit}>♠</span><span className={s.logoText}>Sequence</span></div>
        <div className={s.teams}>
          {[0,1].map(t=>(
            <div key={t} className={s.teamBadge} style={{borderColor:TEAM_COLORS[t]+'55'}}>
              <span className={s.tdot} style={{background:TEAM_COLORS[t]}}/>
              <span className={s.tname}>{TEAM_NAMES[t]}</span>
              <span className={s.tscore} style={{color:TEAM_COLORS[t]}}>{game.teamSeqs[t]}/{WINS_NEEDED}</span>
            </div>
          ))}
        </div>
        <div className={s.headerRight}>
          <div className={s.myBadge} style={{borderColor:mySlot>=0?PLAYER_COLORS[mySlot]+'66':'var(--border2)'}}>
            <span className={s.myDot} style={{background:mySlot>=0?PLAYER_COLORS[mySlot]:'var(--text3)'}}/>
            {user.displayName}
            {mySlot>=0&&<span style={{color:PLAYER_COLORS[mySlot],fontSize:'11px'}}> (P{mySlot+1})</span>}
          </div>
          <button className={s.exitBtn} onClick={handleExitGame}>✕ Exit</button>
        </div>
      </header>

      <div className={s.body}>
        <div className={s.left}>
          {/* Player turn indicators (you can only see your own hand) */}
          <div className={s.turnTabs}>
            {game.playerNames.map((name,i)=>{
              const lp=lobbyPlayers[i];
              const color=lp?.color||PLAYER_COLORS[i];
              const isActive=i===cp;
              const isMe=i===mySlot;
              return(
                <div key={i}
                  className={`${s.ttab} ${isMe?s.ttabView:''} ${isActive?s.ttabActive:''}`}
                  style={isActive?{borderColor:color,color:color,background:color+'18'}:{}}>
                  <span className={s.ttabDot} style={{background:color}}/>
                  <span className={s.ttabName}>{name}</span>
                  {isActive&&<span className={s.ttabTurn}>🎯</span>}
                  {isMe&&<span className={s.ttabYou}>you</span>}
                </div>
              );
            })}
          </div>

          {/* Status */}
          <div className={`${s.status} ${isMyTurn&&!turnDone?s.statusActive:''}`}>
            <span className={s.statusDot} style={{background:game.winner!==null?'#f0c040':isMyTurn?PLAYER_COLORS[cp]:'var(--text3)'}}/>
            <span className={s.statusMsg}>{getStatusMsg()}</span>
          </div>

          {/* Board */}
          <div className={s.boardScroll}>
            <div className={s.board}>
              {BOARD_LAYOUT.map((row,r)=>row.map((cellStr,c)=>{
                const chipTeam=game.chips[r][c];
                const isInSeq=game.sequences.some(sq=>sq.cells.some(([a,b])=>a===r&&b===c));
                const highlight=getHighlight(r,c,cellStr);
                return <Cell key={`${r}-${c}`} cellStr={cellStr} chipTeam={chipTeam} isInSeq={isInSeq} highlight={highlight} onClick={()=>onCellClick(r,c)}/>;
              }))}
            </div>
          </div>

          {/* Hand — always your own; opponents' cards stay hidden */}
          <div className={s.handSection}>
            <div className={s.handLabel}>
              <span style={{color:mySlot>=0?(lobbyPlayers[mySlot]?.color||PLAYER_COLORS[mySlot]):'var(--text3)'}}>
                {mySlot>=0?'Your Hand':'Spectating'}
              </span>
              {mySlot<0&&<span className={s.viewOnly}> — hands are hidden</span>}
              {isMyTurn&&!turnDone&&<span className={s.yourTurnTag}>Your turn!</span>}
            </div>
            <div className={s.hand}>
              {viewingHand.map((card,i)=>(
                <PlayingCard key={`${card}-${i}`} card={card}
                  selected={selIdx===i}
                  disabled={!isMyTurn||turnDone}
                  onClick={()=>onCardClick(i,card)}/>
              ))}
            </div>
            {isMyTurn&&turnDone&&game.winner===null&&(
              <button className={s.endBtn} onClick={endTurn}>
                End Turn → {game.playerNames[(cp+1)%numPlayers]}
              </button>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <aside className={s.sidebar}>
          {game.winner!==null&&(
            <WinDashboard game={game} mySlot={mySlot} onBackToLobby={handleExitGame}/>
          )}
          <div className={s.sCard}>
            <div className={s.sTitle}>Players</div>
            {game.playerNames.map((name,i)=>{
              const lp=lobbyPlayers[i];
              const color=lp?.color||PLAYER_COLORS[i];
              const isActive=i===cp;
              const team=getTeam(i);
              return(
                <div key={i} className={`${s.playerRow} ${isActive?s.playerActive:''}`}
                  style={isActive?{borderColor:color+'44',background:color+'0a'}:{}}>
                  <div className={s.pAvatar} style={{background:color}}>{name[0].toUpperCase()}</div>
                  <div className={s.pInfo}>
                    <div className={s.pName}>{name}{i===mySlot&&<span className={s.youTag}>you</span>}</div>
                    <div className={s.pTeam} style={{color:TEAM_COLORS[team]}}>{TEAM_NAMES[team]}</div>
                  </div>
                  {isActive&&<div className={s.pTurnDot}/>}
                </div>
              );
            })}
          </div>

          <div className={s.sCard}>
            <div className={s.sTitle}>Sequences</div>
            {[0,1].map(t=>(
              <div key={t} className={s.seqRow}>
                <span className={s.seqBar} style={{background:TEAM_COLORS[t]}}/>
                <span className={s.seqTeamName}>{TEAM_NAMES[t]}</span>
                <div className={s.pips}>
                  {Array.from({length:WINS_NEEDED}).map((_,i)=>(
                    <div key={i} className={`${s.pip} ${i<game.teamSeqs[t]?s.pipOn:''}`}
                      style={i<game.teamSeqs[t]?{background:TEAM_COLORS[t]}:{}}/>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className={s.sCard}>
            <div className={s.sTitle}>Jack Cards</div>
            <div className={s.jackRow}><span className={s.jackBadge} style={{background:'#3a1f1f',color:'#e84040'}}>1J ♠♥</span><span className={s.jackDesc}>Remove any opponent chip</span></div>
            <div className={s.jackRow}><span className={s.jackBadge} style={{background:'#1a3a2a',color:'#30c060'}}>2J ♦♣</span><span className={s.jackDesc}>Place chip anywhere</span></div>
          </div>

          <div className={s.sCard} style={{flex:1}}>
            <div className={s.sTitle}>Game Log</div>
            <div className={s.log}>
              {(game.log||[]).map((entry,i)=>(
                <div key={i} className={`${s.logEntry} ${i===0?s.logNew:''}`}>{entry}</div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
