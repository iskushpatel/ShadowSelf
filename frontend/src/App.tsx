import { useEffect, useState } from "react";
import { NavLink, Route, Routes, useNavigate } from "react-router-dom";
import {
  Activity, ArrowRight, Check, CircleHelp, Clock3, FileUp, Github,
  History, LockKeyhole, Mail, MessageCircle, Plus, Send, ShieldCheck,
  Sparkles, Upload, X,
} from "lucide-react";

type Profile = {
  snapshot_id: string; user_id: string; posts_analyzed: number; created_at: string;
  headline?: string | null; perceived_as?: string | null; summary?: string | null;
  archetype?: string | null; ocean: Record<string, number | null>;
  ocean_confidence?: Record<string, number> | null;
  ocean_readable?: Record<string, string> | null; strengths?: string[] | null;
  blind_spots?: string[] | null; communication_style?: string | null;
  emotional_signature?: string | null; how_to_connect?: string | null;
  topics?: Array<Record<string, unknown>> | null;
  sentiment_summary?: Record<string, unknown> | null;
};
type HistoryItem = { snapshot_id: string; created_at: string; summary?: string | null; posts_analyzed: number };
type SourceResult = { user_id: string; source: string; ingested_count: number; deduped_count: number };
type SourceKey = "github" | "reddit" | "reddit_zip" | "manual" | "gmail" | "linkedin" | "instagram" | "facebook";

const API = async <T,>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(path, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || `Request failed (${response.status})`);
  return body as T;
};
const getUserId = () => localStorage.getItem("shadowself_user_id");
const setUserId = (id: string) => localStorage.setItem("shadowself_user_id", id);
const prettyDate = (value: string) => new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const traitNames: Record<string, string> = { openness: "Openness", conscientiousness: "Conscientiousness", extraversion: "Extraversion", agreeableness: "Agreeableness", neuroticism: "Neuroticism" };
const traitColors: Record<string, string> = { openness: "#aa8e12", conscientiousness: "#5d795f", extraversion: "#b96854", agreeableness: "#7771ad", neuroticism: "#64869b" };

function App() {
  const [userId, setCurrentUserId] = useState(getUserId());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sourceCounts, setSourceCounts] = useState<Record<string, number>>(() => JSON.parse(localStorage.getItem("shadowself_source_counts") || "{}"));
  const [notice, setNotice] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!userId) return;
    API<Record<string, number>>(`/workspace/${userId}/sources`).then(counts => {
      setSourceCounts(counts); localStorage.setItem("shadowself_source_counts", JSON.stringify(counts));
    }).catch(() => {});
  }, [userId]);

  useEffect(() => {
    if (!helpOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setHelpOpen(false); };
    window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close);
  }, [helpOpen]);

  useEffect(() => {
    if (!userId) return;
    API<Profile>(`/profile/${userId}`).then(setProfile).catch(() => setProfile(null));
  }, [userId]);

  useEffect(() => {
    const token = localStorage.getItem("shadowself_oauth_gmail");
    if (!token) return;
    localStorage.removeItem("shadowself_oauth_gmail");
    ingest("gmail", { access_token: token }).catch((error) => {
      setNotice(error instanceof Error ? `Gmail connection failed: ${error.message}` : "Gmail connection failed.");
    });
  }, []);

  async function ingest(source: SourceKey, payload: Record<string, unknown> | FormData) {
    const paths: Record<SourceKey, string> = { github: "/ingest/github", reddit: "/ingest/reddit-live", reddit_zip: "/ingest/reddit-upload", manual: "/ingest/manual", gmail: "/ingest/gmail", linkedin: "/ingest/linkedin-zip", instagram: "/ingest/instagram-zip", facebook: "/ingest/facebook-zip" };
    const workspaceId = userId || (await API<{user_id: string}>("/workspace", {method: "POST"})).user_id;
    if (payload instanceof FormData) payload.set("user_id", workspaceId);
    const result = await API<SourceResult>(paths[source], payload instanceof FormData ? { method: "POST", body: payload } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, user_id: workspaceId }) });
    setUserId(result.user_id); setCurrentUserId(result.user_id);
    const next = await API<Record<string, number>>(`/workspace/${result.user_id}/sources`);
    setSourceCounts(next); localStorage.setItem("shadowself_source_counts", JSON.stringify(next));
    setNotice(`${result.ingested_count} items added from ${result.source.replaceAll("_", " ")}.`);
    return result;
  }

  async function disconnect(source: string) {
    if (!userId || !window.confirm(`Remove imported ${source.replaceAll("_", " ")} items from this workspace? Existing history snapshots will remain.`)) return;
    try {
      await API(`/workspace/${userId}/sources/${source}`, {method: "DELETE"});
      const counts = await API<Record<string, number>>(`/workspace/${userId}/sources`);
      setSourceCounts(counts); localStorage.setItem("shadowself_source_counts", JSON.stringify(counts));
      setProfile(null);
      setNotice("Source disconnected. Run analysis again to update your reflection.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not disconnect source."); }
  }

  function resetWorkspace() {
    if (!window.confirm("Disconnect this workspace in this browser? Its saved data and history will remain on the server.")) return;
    localStorage.removeItem("shadowself_user_id"); localStorage.removeItem("shadowself_source_counts");
    setCurrentUserId(null); setSourceCounts({}); setProfile(null); setNotice("New workspace ready."); navigate("/sources");
  }

  async function analyze() {
    if (!userId) throw new Error("Add a writing source first.");
    await API(`/analyze/${userId}`, { method: "POST" });
    const next = await API<Profile>(`/profile/${userId}`);
    setProfile(next); navigate("/reflection");
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <Brand />
      <div className="nav-caption">Your space</div>
      <AppNav />
      <div className="sidebar-foot"><ShieldCheck size={18} /><p>Your writing stays yours.<br /><span>Review or remove sources anytime.</span></p></div>
    </aside>
    <main className="main-area">
      <div className="topbar"><div className="mobile-brand"><Brand /></div><div className="crumb">Your space <span>/</span> <b>Reflection workspace</b></div><div className="top-actions"><span className="session-pill"><span /> Local workspace</span><button className="icon-button" title="How to use ShadowSelf" aria-label="How to use ShadowSelf" onClick={()=>setHelpOpen(true)}><CircleHelp size={18} /></button></div></div>
      {helpOpen && <HelpGuide onClose={()=>setHelpOpen(false)} />}
      {notice && <div className="notice" role="status"><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notification"><X size={16} /></button></div>}
      <Routes>
        <Route path="/" element={<SourcesPage onIngest={ingest} sourceCounts={sourceCounts} userId={userId} onAnalyze={analyze} onDisconnect={disconnect} onReset={resetWorkspace} />} />
        <Route path="/sources" element={<SourcesPage onIngest={ingest} sourceCounts={sourceCounts} userId={userId} onAnalyze={analyze} onDisconnect={disconnect} onReset={resetWorkspace} />} />
        <Route path="/reflection" element={<ReflectionPage profile={profile} userId={userId} sourceCounts={sourceCounts} />} />
        <Route path="/history" element={<HistoryPage userId={userId} />} />
        <Route path="*" element={<SourcesPage onIngest={ingest} sourceCounts={sourceCounts} userId={userId} onAnalyze={analyze} onDisconnect={disconnect} onReset={resetWorkspace} />} />
      </Routes>
    </main>
    <nav className="mobile-nav" aria-label="Primary navigation"><AppNav /></nav>
  </div>;
}

function Brand() { return <NavLink to="/sources" className="brand"><span className="brand-mark">S</span><span>shadow<span className="brand-light">self</span></span></NavLink>; }
function AppNav() { return <div className="nav-links"><NavLink to="/sources" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}><FileUp size={18} /><span>Sources</span></NavLink><NavLink to="/reflection" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}><Activity size={18} /><span>Reflection</span></NavLink><NavLink to="/history" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}><Clock3 size={18} /><span>History</span></NavLink></div>; }

function HelpGuide({onClose}:{onClose:()=>void}) {
  const steps = [
    ["01", "Choose sources", "Paste writing or add a public GitHub or Reddit username. Use sources from the same person."],
    ["02", "Review your collection", "Check the item counts. Disconnect a source to remove its imported items, or start a new workspace."],
    ["03", "Analyze writing", "Select Analyze my writing to generate a reflection from the current collection."],
    ["04", "Explore results", "Open Reflection to view patterns and History to revisit earlier snapshots. Results are estimates, not a diagnosis."],
  ];
  return <div className="help-overlay" onClick={onClose}><section className="help-dialog" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={e=>e.stopPropagation()}><div className="help-heading"><div><h2 id="help-title">How to use ShadowSelf</h2><p>A quick guide to your workspace.</p></div><button className="icon-button" onClick={onClose} aria-label="Close guide" autoFocus><X size={18}/></button></div><div className="help-cards">{steps.map(([number,title,body])=><article className="help-card" key={number}><span>{number}</span><div><h3>{title}</h3><p>{body}</p></div></article>)}</div><button className="button yellow full" onClick={onClose}>Got it</button></section></div>;
}

function SourcesPage({ onIngest, sourceCounts, userId, onAnalyze, onDisconnect, onReset }: { onIngest: (s: SourceKey,p:Record<string,unknown>|FormData)=>Promise<SourceResult>; sourceCounts: Record<string,number>; userId: string|null; onAnalyze: ()=>Promise<void>; onDisconnect:(source:string)=>Promise<void>; onReset:()=>void }) {
  const [busy, setBusy] = useState(""); const [error, setError] = useState(""); const [github, setGithub] = useState(""); const [reddit, setReddit] = useState(""); const [text, setText] = useState(""); const [analyzing, setAnalyzing] = useState(false);
  async function run(key: string, fn: () => Promise<unknown>) { setError(""); setBusy(key); try { await fn(); } catch(e) { setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(""); } }
  async function upload(source: SourceKey, file?: File) { if(!file) return; const form=new FormData(); form.append("file",file); if(userId) form.append("user_id",userId); await onIngest(source,form); }
  const total=Object.values(sourceCounts).reduce((a,b)=>a+b,0);
  return <div className="page-wrap"><header className="page-header"><div><h1>Choose your sources</h1><p>Bring together writing you choose to share. You can review what was collected before analyzing it.</p></div><div className="privacy-chip"><LockKeyhole size={15}/> Your workspace</div></header>
    {error && <div className="error-box" role="alert">{error}</div>}
    <section className="source-layout"><div className="source-main">
      <section className="paste-panel"><div className="paste-top"><div><h2>Start with writing you choose</h2><p>Paste a sample from any source. We’ll keep it grouped as your writing sample.</p></div><span className="paste-icon"><Send size={20}/></span></div><label className="sr-only" htmlFor="writing-text">Your writing</label><textarea id="writing-text" value={text} onChange={e=>setText(e.target.value)} placeholder="Paste a few posts, messages, or notes here…" rows={5}/><div className="paste-actions"><span>{text.trim().length} characters</span><button className="button dark" disabled={!text.trim()||!!busy} onClick={()=>run("manual",async()=>{await onIngest("manual",{text,source_name:"manual_paste"});setText("");})}>{busy==="manual"?<><span className="spinner"/>Adding…</>:<>Add writing <ArrowRight size={16}/></>}</button></div></section>
      <div className="section-heading"><div><h2>Connect a source</h2><p>Choose one to continue. You can add more later.</p></div></div>
      <div className="source-list">
        <div className="reddit-export"><span>Reddit feed unavailable? <a href="https://www.reddit.com/settings/data-request" target="_blank" rel="noreferrer">Request your data</a> and upload the ZIP.</span><label className="button outline upload-button">Upload Reddit ZIP<input type="file" accept=".zip" disabled={!!busy} onChange={e=>{const file=e.target.files?.[0];run("reddit_zip",()=>upload("reddit_zip",file));e.currentTarget.value="";}} /></label></div>
        <SourceRow icon={<Github size={19}/>} title="GitHub" subtitle="Public profile, repositories, and activity" count={sourceCounts.github} reliability="Public source" action={sourceCounts.github ? <button className="button outline" onClick={()=>onDisconnect("github")}>Disconnect</button> : <form className="inline-form" onSubmit={e=>{e.preventDefault();run("github",()=>onIngest("github",{github_username:github,username:github}));}}><input aria-label="GitHub username" value={github} onChange={e=>setGithub(e.target.value)} placeholder="username"/><button className="button outline" disabled={!github||!!busy}>{busy==="github"?<span className="spinner"/>:<Plus size={15}/>} Add</button></form>} />
        <SourceRow icon={<MessageCircle size={19}/>} title="Reddit" subtitle="Public posts and comments by username" count={sourceCounts.reddit_live} reliability="Public source" action={sourceCounts.reddit_live ? <button className="button outline" onClick={()=>onDisconnect("reddit_live")}>Disconnect</button> : <form className="inline-form" onSubmit={e=>{e.preventDefault();run("reddit",()=>onIngest("reddit",{reddit_username:reddit,username:reddit}));}}><input aria-label="Reddit username" value={reddit} onChange={e=>setReddit(e.target.value)} placeholder="username"/><button className="button outline" disabled={!reddit||!!busy}>{busy==="reddit"?<span className="spinner"/>:<Plus size={15}/>} Add</button></form>} />
        <SourceRow icon={<Mail size={19}/>} title="Gmail" subtitle="Connect with Google to import messages" count={sourceCounts.gmail} reliability="OAuth" action={<a className="button outline" href="/oauth/gmail/start">Connect <ArrowRight size={15}/></a>} />
        <SourceRow icon={<Upload size={19}/>} title="Your exports" subtitle="LinkedIn, Instagram, or Facebook data archives" count={(sourceCounts.linkedin||0)+(sourceCounts.meta||0)} reliability="Your export" action={<label className="button outline upload-button">Upload ZIP <input type="file" accept=".zip" onChange={e=>{const file=e.target.files?.[0];const n=file?.name.toLowerCase()||"";const source:SourceKey=n.includes("linkedin")?"linkedin":n.includes("instagram")?"instagram":"facebook";run(source,()=>upload(source,file));e.currentTarget.value="";}} /></label>} />
      </div>
    </div><aside className="source-aside"><h2>Your collection</h2><div className="collection-total"><strong>{total}</strong><span>items collected</span></div><div className="collection-line"><span>Sources added</span><b>{Object.values(sourceCounts).filter(Boolean).length}</b></div><p className="aside-note">Review your imported sources before analyzing.</p>{Object.entries(sourceCounts).filter(([,count])=>count>0).map(([source,count])=><div className="collection-source" key={source}><span>{source.replaceAll("_"," ")} · {count}</span><button onClick={()=>onDisconnect(source)}>Remove</button></div>)}<button className="button yellow full" disabled={!userId||total===0||analyzing} onClick={async()=>{setAnalyzing(true);setError("");try{await onAnalyze();}catch(e){setError(e instanceof Error?e.message:"Analysis failed.");}finally{setAnalyzing(false);}}}>{analyzing?<><span className="spinner dark-spin"/>Analyzing writing…</>:<>Analyze my writing <ArrowRight size={16}/></>}</button>{userId&&<button className="reset-button" onClick={onReset}>Disconnect workspace</button>}<p className="privacy-caption"><ShieldCheck size={15}/> AI estimates are reflections, not a clinical assessment.</p></aside></section>
  </div>;
}

function SourceRow({icon,title,subtitle,count,reliability,action}:{icon:React.ReactNode;title:string;subtitle:string;count?:number;reliability:string;action:React.ReactNode}){return <div className="source-row"><span className="source-icon">{icon}</span><div className="source-description"><strong>{title}</strong><span>{subtitle}</span><small>{reliability}{count?` · ${count} items collected`:""}</small></div><div className="source-action">{action}</div></div>}

function ReflectionPage({profile,userId,sourceCounts}:{profile:Profile|null;userId:string|null;sourceCounts:Record<string,number>}) {
  if(!userId) return <EmptyPage title="Your reflection starts with your writing" body="Add a source first. When analysis is ready, your reflection and its evidence will appear here." link="/sources" action="Choose sources" icon={<Sparkles size={22}/>}/>;
  if(!profile) return <EmptyPage title="No reflection yet" body="Add writing sources and run an analysis to create your first reflection." link="/sources" action="Go to sources" icon={<Activity size={22}/>}/>;
  const ocean=profile.ocean||{}; const count=profile.posts_analyzed||0;
  return <div className="page-wrap"><header className="page-header"><div><h1>Your reflection</h1><p>A view of the patterns in your writing. Explore the signals behind each insight.</p></div><span className="updated">Updated {prettyDate(profile.created_at)}</span></header>
    <section className="summary-band"><div className="summary-content"><h2>{profile.headline||profile.archetype||"Patterns in your writing"}</h2><p>{profile.summary||profile.perceived_as||"Your profile is ready to explore."}</p><div className="summary-tags"><span>Based on {count} posts</span><span>AI-generated reflection</span></div></div><div className="signal-box"><small>Signal from available writing</small><strong>{count>=100?"High":count>=30?"Medium":"Early"} confidence</strong><span>{count} posts analyzed</span></div></section>
    <section className="reflection-grid"><div className="traits-panel"><div className="panel-heading"><div><h2>Big Five patterns</h2><p>Estimated from writing · confidence varies by trait</p></div></div>{Object.entries(traitNames).map(([key,name])=>{const value=ocean[key];const confidence=profile.ocean_confidence?.[key];return <div className="trait-row" key={key}><div className="trait-top"><strong>{name}</strong><span>{value==null?"Not available":`${Math.round(value*100)}%`}</span></div><div className="trait-track"><div className="trait-fill" style={{width:`${Math.max(0,Math.min(100,(value||0)*100))}%`,background:traitColors[key]}}/></div>{confidence!=null&&<small>Model confidence: {Math.round(confidence*100)}%</small>}{profile.ocean_readable?.[key]&&<p className="trait-description">{profile.ocean_readable[key]}</p>}</div>})}<p className="disclaimer"><CircleHelp size={16}/> These are AI estimates from writing patterns, not a clinical assessment.</p></div>
    <div className="reflection-side"><section className="evidence-panel"><div className="panel-heading"><div><h2>Sources in this reflection</h2><p>What the analysis used</p></div></div>{Object.keys(sourceCounts).filter(k=>sourceCounts[k]>0).length?Object.entries(sourceCounts).filter(([,n])=>n>0).map(([key,n])=><div className="evidence-row" key={key}><span className="evidence-dot"><Check size={14}/></span><span><strong>{key.replaceAll("_"," ")}</strong><small>{n} items collected</small></span></div>):<p className="empty-inline">Source details are available in the Sources page for this session.</p>}</section><section className="insight-panel"><h2>How to read this</h2><p>These patterns describe how your writing may come across. They don’t define your personality or intentions.</p></section></div></section>
    <section className="details-grid"><DetailList title="Strengths that show up" items={profile.strengths||[]} empty="Strengths will appear here when available."/><DetailList title="Areas to keep in mind" items={profile.blind_spots||[]} empty="No blind spots were returned for this snapshot."/><DetailList title="How you communicate" items={profile.communication_style?[profile.communication_style]:[]} empty="No communication summary available."/><DetailList title="Topics you return to" items={(profile.topics||[]).map(t=>String(t.insight||t.theme||t.topic||"Topic"))} empty="No recurring topics available."/></section>
  </div>;
}

function DetailList({title,items,empty}:{title:string;items:string[];empty:string}){return <section className="detail-panel"><h2>{title}</h2>{items.length?<ul>{items.map((x,i)=><li key={i}>{x}</li>)}</ul>:<p>{empty}</p>}</section>}
function EmptyPage({title,body,link,action,icon}:{title:string;body:string;link:string;action:string;icon:React.ReactNode}){return <div className="empty-page"><div className="empty-icon">{icon}</div><h1>{title}</h1><p>{body}</p><NavLink className="button dark" to={link}>{action}<ArrowRight size={16}/></NavLink></div>}

function HistoryPage({ userId }: { userId: string | null }) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    API<HistoryItem[]>(`/profile/${userId}/history`)
      .then(setItems)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load history."))
      .finally(() => setLoading(false));
  }, [userId]);
  let content;
  if (!userId) {
    content = <EmptyPage title="No reflections to revisit" body="Create a reflection first. New snapshots will appear here." link="/sources" action="Choose sources" icon={<History size={22} />} />;
  } else if (loading) {
    content = <div className="loading-state"><span className="spinner" />Loading history…</div>;
  } else if (error) {
    content = <div className="error-box" role="alert">{error}</div>;
  } else if (items.length === 0) {
    content = <EmptyPage title="Your first snapshot is waiting" body="Run an analysis to save a reflection here. Each later analysis creates another snapshot." link="/sources" action="Choose sources" icon={<History size={22} />} />;
  } else {
    content = <div className="history-list">{items.map((item, i) => <article className="history-item" key={item.snapshot_id}><span className={`history-badge ${i === 0 ? "latest" : ""}`}>{i === 0 ? "Latest" : "Snapshot"}</span><div className="history-date">{prettyDate(item.created_at)}</div><p>{item.summary || "Reflection snapshot"}</p><div className="history-meta">{item.posts_analyzed} posts analyzed</div></article>)}</div>;
  }
  return <div className="page-wrap"><header className="page-header"><div><h1>Reflection history</h1><p>Revisit earlier snapshots and see how your writing collection changes.</p></div></header>{content}</div>;
}

export default App;
