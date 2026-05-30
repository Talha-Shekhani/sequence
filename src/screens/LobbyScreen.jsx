import React,{useState,useEffect} from 'react';
import {subscribeLobby,getLobby,joinLobby,leaveLobby,startGame,getGameState,clearGameState,clearLobby,deserializeGame} from '../store';
import {initGameState,WINS_NEEDED} from '../gameLogic';
import s from './LobbyScreen.module.css';

const MAX=4;
const SLOT_LABELS=['Player 1','Player 2','Player 3','Player 4'];
const TEAM_INFO=[{name:'Blue Team',slots:'Slots 1 & 3',color:'#4488ff'},{name:'Green Team',slots:'Slots 2 & 4',color:'#30c060'}];

export default function LobbyScreen({user,onGameStart,onLogout}) {
  const [lobby,setLobby]=useState(null);
  const [joining,setJoining]=useState(false);
  const [error,setError]=useState('');
  const [starting,setStarting]=useState(false);

  useEffect(()=>{
    const unsub=subscribeLobby(async(l)=>{
      setLobby(l);
      if(l?.startedAt){
        const gs=deserializeGame(await getGameState());
        if(gs) onGameStart(gs,l);
      }
    });
    return()=>unsub();
  },[onGameStart]);

  async function handleJoin(){
    setJoining(true);setError('');
    try{
      const res=await joinLobby(user);
      if(!res.ok){setError(res.error);return;}
      setLobby(res.lobby);
    }catch(err){setError('Connection error.');console.error(err);}
    finally{setJoining(false);}
  }

  async function handleLeave(){
    await leaveLobby(user.id);
  }

  async function handleStart(){
    const l=await getLobby();
    if(!l||l.players.length<2){setError('Need at least 2 players');return;}
    setStarting(true);
    try{
      const gs=await startGame(l,initGameState);
      onGameStart(gs,l);
    }catch(err){setError('Connection error.');console.error(err);setStarting(false);}
  }

  async function handleReset(){
    await clearLobby();await clearGameState();
  }

  const mySlot=lobby?.players?.find(p=>p.id===user.id);
  const isInLobby=!!mySlot;
  const count=lobby?.players?.length||0;
  const canStart=isInLobby&&count>=2&&!lobby?.startedAt;
  const isHost=isInLobby&&lobby?.players?.[0]?.id===user.id;

  return (
    <div className={s.page}>
      <header className={s.header}>
        <div className={s.logo}><span className={s.logoSuit}>♠</span><span className={s.logoText}>Sequence</span></div>
        <div className={s.userInfo}>
          <div className={s.avatar} style={{background:mySlot?.color||'var(--surface2)'}}>{user.displayName[0].toUpperCase()}</div>
          <span className={s.userName}>{user.displayName}</span>
          <button className={s.logoutBtn} onClick={onLogout}>Sign out</button>
        </div>
      </header>

      <div className={s.body}>
        <div className={s.main}>
          <div className={s.titleRow}>
            <h1 className={s.title}>Game Lobby</h1>
            <span className={s.countBadge}>{count}/{MAX} players</span>
          </div>
          <p className={s.desc}>Waiting for players to join. Need 2–4 players to start.</p>

          {error&&<div className={s.error}>{error}</div>}

          <div className={s.slots}>
            {SLOT_LABELS.map((label,i)=>{
              const player=lobby?.players?.[i];
              const isMe=player?.id===user.id;
              const teamIdx=i%2===0?0:1;
              return (
                <div key={i} className={`${s.slot} ${player?s.slotFilled:s.slotEmpty}`}
                  style={player?{borderColor:player.color+'44'}:{}}>
                  <div className={s.slotNum} style={{background:player?player.color:'var(--surface2)',color:player?'#fff':'var(--text3)'}}>{i+1}</div>
                  <div className={s.slotInfo}>
                    {player?(
                      <>
                        <span className={s.slotName}>{player.displayName}{isMe&&<span className={s.youTag}>you</span>}</span>
                        <span className={s.slotTeam} style={{color:TEAM_INFO[teamIdx].color}}>{TEAM_INFO[teamIdx].name}</span>
                      </>
                    ):(
                      <>
                        <span className={s.slotEmpty2}>{label}</span>
                        <span className={s.slotWaiting}><span className={s.dot}/><span className={s.dot}/><span className={s.dot}/>Waiting...</span>
                      </>
                    )}
                  </div>
                  {player&&<div className={s.slotAv} style={{background:player.color}}>{player.displayName[0].toUpperCase()}</div>}
                </div>
              );
            })}
          </div>

          <div className={s.actions}>
            {!isInLobby&&!lobby?.startedAt&&(
              <button className={s.btnPrimary} onClick={handleJoin} disabled={joining||count>=MAX}>
                {joining?<span className={s.spinner}/>:'Join Game'}
              </button>
            )}
            {isInLobby&&!lobby?.startedAt&&(
              <>
                <button className={s.btnPrimary} onClick={handleStart} disabled={!canStart||starting}>
                  {starting?<span className={s.spinner}/>:count<2?`Waiting for players (${count}/2)...`:`Start Game (${count} players)`}
                </button>
                <button className={s.btnSecondary} onClick={handleLeave}>Leave Lobby</button>
              </>
            )}
            {lobby?.startedAt&&(
              <button className={s.btnPrimary} onClick={async()=>{const gs=deserializeGame(await getGameState());const l=await getLobby();if(gs&&l)onGameStart(gs,l);}}>
                Rejoin Game in Progress
              </button>
            )}
          </div>

          {isHost&&<button className={s.resetLink} onClick={handleReset}>Reset lobby & game</button>}
        </div>

        <div className={s.aside}>
          <div className={s.infoCard}>
            <h3 className={s.infoTitle}>Teams</h3>
            {TEAM_INFO.map((t,i)=>(
              <div key={i} className={s.teamRow}>
                <span className={s.teamDot} style={{background:t.color}}/>
                <div><div className={s.teamName}>{t.name}</div><div className={s.teamSlots}>{t.slots}</div></div>
              </div>
            ))}
          </div>
          <div className={s.infoCard}>
            <h3 className={s.infoTitle}>How to Win</h3>
            <ul className={s.ruleList}>
              <li>Teams are paired by seat number</li>
              <li>Get 5 chips in a row to form a sequence</li>
              <li>First team to {WINS_NEEDED} sequences wins</li>
              <li>Jacks are wild — use them wisely!</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
