import React,{useState,useEffect} from 'react';
import AuthScreen from './screens/AuthScreen';
import LobbyScreen from './screens/LobbyScreen';
import GameScreen from './screens/GameScreen';
import {getSession,clearSession,getLobby,getGameState,refreshUser,deserializeGame} from './store';
import {isFirebaseConfigured} from './firebase';

export default function App(){
  const [user,setUser]=useState(null);
  const [screen,setScreen]=useState('loading'); // loading | auth | lobby | game
  const [gameData,setGameData]=useState(null);
  const [lobbyData,setLobbyData]=useState(null);

  useEffect(()=>{
    let cancelled=false;
    (async()=>{
      const sess=getSession();
      if(!sess){if(!cancelled)setScreen('auth');return;}
      // Refresh account (so stats etc. are current); fall back to cached session.
      const fresh=await refreshUser(sess.id).catch(()=>null);
      const u=fresh||sess;
      if(cancelled)return;
      setUser(u);
      const lobby=await getLobby().catch(()=>null);
      const gs=deserializeGame(await getGameState().catch(()=>null));
      if(cancelled)return;
      if(lobby?.startedAt&&gs){setLobbyData(lobby);setGameData(gs);setScreen('game');}
      else setScreen('lobby');
    })();
    return()=>{cancelled=true;};
  },[]);

  function onAuth(u){setUser(u);setScreen('lobby');}
  function onLogout(){clearSession();setUser(null);setScreen('auth');setGameData(null);setLobbyData(null);}
  function onGameStart(gs,lobby){setGameData(gs);setLobbyData(lobby);setScreen('game');}
  function onBackToLobby(){setGameData(null);setLobbyData(null);setScreen('lobby');}

  if(!isFirebaseConfigured) return <ConfigNotice/>;
  if(screen==='loading') return <Splash/>;
  if(screen==='auth') return <AuthScreen onAuth={onAuth}/>;
  if(screen==='lobby') return <LobbyScreen user={user} onGameStart={onGameStart} onLogout={onLogout}/>;
  if(screen==='game') return <GameScreen user={user} initialGame={gameData} lobby={lobbyData} onBackToLobby={onBackToLobby}/>;
  return null;
}

function Splash(){
  return <div style={{display:'grid',placeItems:'center',height:'100vh',color:'#c8c0e0',fontSize:'22px',fontWeight:700}}>
    <div><span style={{color:'#a060e0'}}>♠</span> Sequence</div>
  </div>;
}

function ConfigNotice(){
  return <div style={{display:'grid',placeItems:'center',height:'100vh',padding:24}}>
    <div style={{maxWidth:520,background:'#1a1626',border:'1px solid #3a3450',borderRadius:14,padding:28,color:'#c8c0e0',lineHeight:1.6}}>
      <h2 style={{marginTop:0,color:'#e84040'}}>⚠ Firebase not configured</h2>
      <p>Add your Firebase project config so the app can connect.</p>
      <p>Edit <code style={{color:'#f0c040'}}>src/firebase.js</code> and paste your <code>firebaseConfig</code>, or create a <code>.env</code> file with the <code>VITE_FIREBASE_*</code> values. Then restart the dev server.</p>
    </div>
  </div>;
}
