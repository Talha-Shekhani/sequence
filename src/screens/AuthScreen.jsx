import React,{useState} from 'react';
import {signup,login} from '../store';
import s from './AuthScreen.module.css';

export default function AuthScreen({onAuth}) {
  const [mode,setMode]=useState('login');
  const [form,setForm]=useState({username:'',password:'',displayName:''});
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);

  function handle(e){setForm(f=>({...f,[e.target.name]:e.target.value}));setError('');}

  async function submit(e){
    e.preventDefault();
    if(!form.username.trim()||!form.password.trim()){setError('All fields required');return;}
    if(form.password.length<4){setError('Password must be at least 4 characters');return;}
    setLoading(true);
    try{
      const res = await (mode==='signup'
        ? signup(form.username.trim(),form.password,form.displayName.trim()||form.username.trim())
        : login(form.username.trim(),form.password));
      setLoading(false);
      if(!res.ok){setError(res.error);return;}
      onAuth(res.user);
    }catch(err){
      setLoading(false);
      setError('Connection error — check your Firebase setup.');
      console.error(err);
    }
  }

  return (
    <div className={s.page}>
      <div className={s.bg}><div className={s.bgCard}>♠</div><div className={s.bgCard}>♥</div><div className={s.bgCard}>♦</div><div className={s.bgCard}>♣</div></div>
      <div className={s.card}>
        <div className={s.logo}><span className={s.logoSuit}>♠</span><span className={s.logoText}>Sequence</span></div>
        <p className={s.sub}>Classic board game for 4 players</p>
        <div className={s.tabs}>
          <button className={`${s.tab} ${mode==='login'?s.active:''}`} onClick={()=>{setMode('login');setError('');}}>Sign In</button>
          <button className={`${s.tab} ${mode==='signup'?s.active:''}`} onClick={()=>{setMode('signup');setError('');}}>Sign Up</button>
        </div>
        <form className={s.form} onSubmit={submit}>
          {mode==='signup'&&<div className={s.field}><label>Display Name</label><input name="displayName" value={form.displayName} onChange={handle} placeholder="How others see you" autoComplete="off"/></div>}
          <div className={s.field}><label>Username</label><input name="username" value={form.username} onChange={handle} placeholder="username" autoComplete="username"/></div>
          <div className={s.field}><label>Password</label><input name="password" type="password" value={form.password} onChange={handle} placeholder="••••••" autoComplete={mode==='signup'?'new-password':'current-password'}/></div>
          {error&&<div className={s.error}>{error}</div>}
          <button className={s.btn} type="submit" disabled={loading}>
            {loading?<span className={s.spinner}/>:mode==='signup'?'Create Account':'Sign In'}
          </button>
        </form>
        <p className={s.hint}>{mode==='signup'?'Already have an account? ':'New here? '}
          <button className={s.link} onClick={()=>{setMode(mode==='signup'?'login':'signup');setError('');}}>{mode==='signup'?'Sign in':'Sign up'}</button>
        </p>
      </div>
    </div>
  );
}
