import React,{useState,useEffect} from 'react';
import {subscribeUser,getRecentMatches} from '../store';
import {TEAM_COLORS,TEAM_NAMES,WINS_NEEDED,getTeam} from '../gameLogic';
import s from './GameScreen.module.css';

export default function WinDashboard({game,mySlot,onBackToLobby}){
  const winner=game.winner;
  const players=game.lobbyPlayers||game.playerNames.map((n,i)=>({id:null,displayName:n,slot:i}));
  const [stats,setStats]=useState({}); // id -> {wins,losses,gamesPlayed}
  const [recent,setRecent]=useState([]);

  // Live per-player win/loss from Firestore.
  useEffect(()=>{
    const unsubs=players.filter(p=>p.id).map(p=>
      subscribeUser(p.id,u=>{if(u)setStats(prev=>({...prev,[p.id]:u}));})
    );
    return()=>unsubs.forEach(u=>u());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  // Recent match history.
  useEffect(()=>{
    let on=true;
    getRecentMatches(6).then(m=>{if(on)setRecent(m);});
    return()=>{on=false;};
  },[]);

  const winColor=TEAM_COLORS[winner];
  const winners=players.filter(p=>getTeam(p.slot)===winner);
  const duration=(game.startedAt&&game.finishedAt)?Math.max(1,Math.round((game.finishedAt-game.startedAt)/60000)):null;

  return(
    <div className={s.sCard} style={{borderColor:winColor+'66',background:winColor+'10'}}>
      <div className={s.dashHead}>
        <span className={s.dashTrophy}>🏆</span>
        <div>
          <div className={s.dashTitle} style={{color:winColor}}>{TEAM_NAMES[winner]} Wins!</div>
          <div className={s.dashSub}>Completed {WINS_NEEDED} sequences{duration?` · ${duration} min`:''}</div>
        </div>
      </div>

      <div className={s.dashSection}>Winning Team</div>
      {winners.map(p=>(
        <div key={p.slot} className={s.dashWinnerRow}>
          <span className={s.dashDot} style={{background:winColor}}/>
          <span className={s.dashName}>{p.displayName}{p.slot===mySlot&&<span className={s.youTag}>you</span>}</span>
          <span className={s.dashSeat}>P{p.slot+1}</span>
        </div>
      ))}

      <div className={s.dashSection}>Player Records</div>
      <div className={s.dashTableHead}>
        <span>Player</span><span>W</span><span>L</span><span>Win%</span>
      </div>
      {players.map(p=>{
        const st=p.id?stats[p.id]:null;
        const w=st?.wins??0, l=st?.losses??0, gp=st?.gamesPlayed??0;
        const pct=gp?Math.round((w/gp)*100):0;
        const team=getTeam(p.slot);
        const won=team===winner;
        return(
          <div key={p.slot} className={s.dashRow}>
            <span className={s.dashRowName}>
              <span className={s.dashDot} style={{background:TEAM_COLORS[team]}}/>
              {p.displayName}{won&&<span className={s.dashWinTag}>W</span>}
            </span>
            <span className={s.dashStat} style={{color:'#30c060'}}>{w}</span>
            <span className={s.dashStat} style={{color:'#e84040'}}>{l}</span>
            <span className={s.dashStat}>{pct}%</span>
          </div>
        );
      })}

      <div className={s.dashSection}>This Game</div>
      <div className={s.dashGameInfo}>
        {[0,1].map(t=>(
          <div key={t} className={s.dashGameTeam}>
            <span className={s.dashDot} style={{background:TEAM_COLORS[t]}}/>
            <span>{TEAM_NAMES[t]}</span>
            <span style={{marginLeft:'auto',color:TEAM_COLORS[t],fontWeight:700}}>{game.teamSeqs[t]} seq</span>
          </div>
        ))}
      </div>

      {recent.length>0&&(
        <>
          <div className={s.dashSection}>Recent Games</div>
          <div className={s.dashRecent}>
            {recent.map((m,i)=>(
              <div key={m.id||i} className={s.dashRecentRow}>
                <span className={s.dashDot} style={{background:TEAM_COLORS[m.winnerTeam]}}/>
                <span>{TEAM_NAMES[m.winnerTeam]}</span>
                <span className={s.dashRecentPlayers}>{(m.players||[]).filter(p=>p.won).map(p=>p.displayName).join(' & ')}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <button className={s.dashBtn} style={{background:winColor}} onClick={onBackToLobby}>Back to Lobby</button>
    </div>
  );
}
