"use client";
import Link from "next/link";
import { NewYearSiteNote, displayNewYearIcon, siteNow, useNewYearSite } from "./NewYearSiteTheme";
import { activeNewYearEvent } from "@/lib/new-year";
import { NewYearIconSettings, NewYearIconLink } from "./NewYearIconSettings";
import { useEffect, useRef, useState } from "react";
import { Shell } from "./Shell";
import { BackgroundScene } from "./PersonalEffects";
import { api } from "@/lib/client";
import { getMyPersonalization, broadcastPersonalization, playNotificationSound, type MyPersonalization } from "@/lib/personal-client";
import { APP_ICONS, ALL_APP_ICONS, iconAsset, CHOICES, POST_BACKGROUNDS, AESTHETICS, FONT_PAIRS, paletteVars, readableText, type Personalization } from "@/lib/personalization";

type ChoiceKey = keyof typeof CHOICES;

export function PersonalizationSettings() {
  const newYearSite=useNewYearSite();
  const [data,setData]=useState<MyPersonalization|null>(null);
  const [s,setS]=useState<Personalization|null>(null);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [pending,setPending]=useState(0);
  const latest=useRef<Personalization|null>(null);
  const queue=useRef<Promise<unknown>>(Promise.resolve());

  useEffect(()=>{
    getMyPersonalization(true).then(d=>{setData(d);setS(d.settings);latest.current=d.settings;}).catch(e=>setError(e.message));
  },[]);

  function save(patch:Partial<Personalization>|null) {
    if(!data?.signedIn||!latest.current)return;
    if(patch){
      const next={...latest.current,...patch};
      latest.current=next;setS(next);
    }
    setPending(n=>n+1);setError("");setMessage("");
    queue.current=queue.current.then(async()=>{
      try{
        const result=await api("/api/personalization",{
          method:"POST",headers:{"content-type":"application/json"},
          body:JSON.stringify(patch?{settings:patch}:{reset:true}),
        }) as {settings:Personalization};
        latest.current=result.settings;setS(result.settings);
        broadcastPersonalization({...data,settings:result.settings});
        setMessage("Saved!");
      }catch(e){
        setError(e instanceof Error?e.message:"Could not save your settings.");
        const d=await getMyPersonalization(true).catch(()=>null);
        if(d){latest.current=d.settings;setS(d.settings);broadcastPersonalization(d);}
      }finally{setPending(n=>n-1);}
    });
  }

  function choice(key:ChoiceKey,label:string){
    if(!s)return null;
    return <label className="personal-field">{label}
      <select value={s[key]} onChange={e=>save({[key]:e.target.value} as Partial<Personalization>)}>
        {CHOICES[key].map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
    </label>;
  }

  const disabled=!data?.signedIn;
  return <Shell>
    <div className="stack personal-settings">
      <div className="card stack">
        <div className="row" style={{justifyContent:"space-between"}}>
          <h1 style={{margin:0}}>Settings</h1>
          <span role="status" className="muted">{pending?"Saving…":message}</span>
        </div>
        <nav className="row personal-jumps" aria-label="Settings sections">
          <a className="btn sm" href="#app-icons">App icons</a>
          <a className="btn sm" href="#customize">Customize</a>
          <a className="btn sm" href="#viewing">Viewing and videos</a>
          <Link className="btn sm" href="/studio">More styles</Link>
        </nav>
        <p className="muted" style={{margin:0}}>Changes save automatically.</p>
        {data&&!data.signedIn?<p className="notice"><Link href="/login">Log in</Link> to choose an app icon and save your customization.</p>:null}
        {error?<p className="danger" role="alert">{error}</p>:null}
      </div>
      {!s&&!error?<div className="card">Loading settings...</div>:null}
      {s?<>
        <section className="card stack" id="app-icons">
          <h2>App icons</h2>
          <NewYearSiteNote/>
          <div className="app-icon-preview">
            <img src={iconAsset((newYearSite ? displayNewYearIcon(s.icon) : s.icon),192)} alt={"Preview of "+(ALL_APP_ICONS.find(i=>i.id===(newYearSite ? displayNewYearIcon(s.icon) : s.icon))?.name??"Classic rainbow")+" app icon"}/>
            <div><strong>Someplace</strong><p className="muted" style={{margin:0}}>{ALL_APP_ICONS.find(i=>i.id===(newYearSite ? displayNewYearIcon(s.icon) : s.icon))?.name}</p></div>
            <div className="browser-icon-preview"><img src={iconAsset((newYearSite ? displayNewYearIcon(s.icon) : s.icon),32)} alt=""/><span>Browser tab</span></div>
          </div>
          <div className="app-icon-grid">
            {newYearSite?<div className="app-icon-option selected ny-default-icon"><img src={iconAsset(displayNewYearIcon("classic"),192)} alt="" width={72} height={72}/><span>{activeNewYearEvent(siteNow())?.kind === "birthday" ? "Birthday" : "New Year"} {newYearSite} default</span></div>:null}
            {APP_ICONS.map(i=><button key={i.id} type="button" className={"app-icon-option"+(!newYearSite&&s.icon===i.id?" selected":"")} aria-pressed={!newYearSite&&s.icon===i.id} disabled={disabled||Boolean(newYearSite)} onClick={()=>save({icon:i.id})}>
              <img src={iconAsset(i.id,192)} alt="" width={72} height={72}/>
              <span>{i.name}</span>
            </button>)}
            <NewYearIconSettings selected={s.icon} disabled={disabled} onSelect={icon=>save({icon})}/>
          </div>
          <NewYearIconLink/>
          <p className="notice" style={{margin:0}}>On iPhone: Share → Add to Home Screen; if you already added it, remove and re-add to change the icon.</p>
        </section>

        <fieldset className="personal-fieldset stack" disabled={disabled}>
          {data?.locked?<p className="notice">Your profile customization is locked. You can still change your app icon, sounds, and viewing preferences.</p>:null}
          <section className="card stack" id="customize">
            <h2>Aesthetic presets</h2>
            {newYearSite?<p className="muted" style={{margin:0}}>You can still change your profile style. The rest of Someplace keeps its New Year site theme until Jan 8.</p>:null}
            <div className="aesthetic-grid">
              <button type="button" className="aesthetic-option" aria-pressed={s.aesthetic==="none"} onClick={()=>save({aesthetic:"none"})}><span>✨</span><strong>My existing theme</strong></button>
              {Object.entries(AESTHETICS).map(([id,p])=><button key={id} type="button" className="aesthetic-option" aria-pressed={s.aesthetic===id}
                style={{background:p.bg,color:p.text,borderColor:p.border,borderRadius:p.radius}} onClick={()=>save({...p.settings,aesthetic:id})}>
                <span>{p.emoji}</span><strong>{p.name}</strong>
              </button>)}
            </div>
          </section>

          <section className="card stack">
            <h2>Customize your profile</h2>
            <div className="personal-profile-preview" style={paletteVars(s.aesthetic) as React.CSSProperties}>
              <BackgroundScene scene={s.scene}/>
              <div className="personal-preview-card">
                <img src={iconAsset(s.icon,192)} alt=""/>
                <div>
                  <strong style={FONT_PAIRS[s.font]?{fontFamily:FONT_PAIRS[s.font].display}:undefined}>{[s.tabEmoji,s.tabTitle||data?.username||"Your profile"].filter(Boolean).join(" ")}</strong>
                  <p style={FONT_PAIRS[s.font]?{fontFamily:FONT_PAIRS[s.font].ui}:undefined}>This is how your profile could look!</p>
                  <span className="loading-pixels" aria-label="Loading animation preview"><i/><i/><i/></span>
                </div>
              </div>
            </div>
            <div className="personal-fields">
              {choice("trail","Profile cursor trail")}
              {choice("entrance","Profile entrance")}
              {choice("scene","Animated background")}
              {choice("loading","Loading animation")}
              {choice("font","Font pairing")}
              <label className="personal-field">Default post background
                <select value={s.cardBackground} onChange={e=>save({cardBackground:e.target.value})}>
                  {POST_BACKGROUNDS.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
            </div>
            <label className="personal-check"><input type="checkbox" disabled={Boolean(newYearSite)} checked={s.applySceneEverywhere} onChange={e=>save({applySceneEverywhere:e.target.checked})}/>Use my animated background across Someplace</label>
            <p className="muted" style={{margin:0}}>You can also give each of your posts its own background using the background menu on that post.</p>
            {data?.username?<Link className="btn" href={"/u/"+data.username}>View my profile</Link>:null}
          </section>

          <section className="card stack">
            <h2>Browser tab and chat</h2>
            <form className="stack" onSubmit={e=>{
              e.preventDefault();
              const f=new FormData(e.currentTarget);
              save({tabTitle:String(f.get("tabTitle")??""),tabEmoji:String(f.get("tabEmoji")??"")});
            }}>
              <div className="personal-fields">
                <label className="personal-field">Tab title<input key={"title"+s.tabTitle} name="tabTitle" defaultValue={s.tabTitle} maxLength={60} placeholder="Someplace"/></label>
                <label className="personal-field">Tab emoji<input key={"emoji"+s.tabEmoji} name="tabEmoji" defaultValue={s.tabEmoji} maxLength={12} placeholder="⭐"/></label>
              </div>
              <button className="btn sm" type="submit">Save tab title</button>
            </form>
            <div className="chat-log personal-chat-preview" data-chat-style={s.chatStyle}>
              <div className={"msg-bubble mine"+(s.chatMine?" preview-colored":"")} data-chat-style={s.chatStyle} style={s.chatMine?{background:s.chatMine,color:readableText(s.chatMine)}:undefined}>Hi there! 👋</div>
              <div className={"msg-bubble"+(s.chatTheirs?" preview-colored":"")} style={s.chatTheirs?{background:s.chatTheirs,color:readableText(s.chatTheirs)}:undefined}>Love your new style!</div>
            </div>
            <div className="personal-fields">
              {choice("chatStyle","Chat bubble style")}
              <label className="personal-field">My chat color
                <span className="row"><input type="color" defaultValue={s.chatMine||"#7956c8"} key={s.chatMine}/>
<button type="button" className="btn sm" onClick={e=>{const input=e.currentTarget.parentElement?.querySelector("input");if(input)save({chatMine:input.value});}}>Use</button>
<button type="button" className="btn sm" onClick={()=>save({chatMine:""})}>Default</button></span>
              </label>
              <label className="personal-field">Other people's chat color
                <span className="row"><input type="color" defaultValue={s.chatTheirs||"#3b3455"} key={s.chatTheirs}/>
                <button type="button" className="btn sm" onClick={e=>{const input=e.currentTarget.parentElement?.querySelector("input");if(input)save({chatTheirs:input.value});}}>Use</button>
                <button type="button" className="btn sm" onClick={()=>save({chatTheirs:""})}>Default</button></span>
              </label>
            </div>
          </section>
        </fieldset>

        <section className="card stack" id="viewing">
          <h2>Viewing and videos</h2>
          <fieldset className="personal-fieldset stack" disabled={disabled}>
            <label className="personal-check"><input type="checkbox" checked={s.autoplayProfileSongs} onChange={e=>save({autoplayProfileSongs:e.target.checked})}/>Autoplay profile songs</label>
            <label className="personal-check"><input type="checkbox" checked={s.showGameViolence} onChange={e=>save({showGameViolence:e.target.checked,...(e.target.checked?{hideGameViolence:false}:{})})}/>Show game violence without blur</label>
            <label className="personal-check"><input type="checkbox" checked={s.hideGameViolence} onChange={e=>save({hideGameViolence:e.target.checked,...(e.target.checked?{showGameViolence:false}:{})})}/>Hide game violence entirely</label>
            <label className="personal-check"><input type="checkbox" checked={s.quality!=="original"} onChange={e=>save({quality:e.target.checked?"low":"original"})}/>Data saver for videos</label>
            {choice("quality","Video quality")}
            <div className="sound-grid">
              <strong>Notification sound</strong>
              {CHOICES.sound.map(([id,name])=><button key={id} type="button" className={"btn sm"+(s.sound===id?" primary":"")} aria-pressed={s.sound===id} onClick={()=>{save({sound:id});playNotificationSound(id);}}>{id==="off"?"🔕 ": "♪ "}{name}</button>)}
            </div>
          </fieldset>
        </section>
        <button type="button" className="btn" disabled={disabled} onClick={()=>save(null)}>Reset customization (keep my app icon)</button>
      </>:null}
    </div>
  </Shell>;
}
