import { useState, useEffect, useCallback } from "react";
import {
  ComposedChart, Line, Bar, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine, Cell, ScatterChart, Scatter,
} from "recharts";

/* ═══════════════════════════════════════════
   CONFIG  ← 배포 후 본인 Render URL로 교체
═══════════════════════════════════════════ */
const API = import.meta.env.VITE_API_URL || "https://krx-shorting-api.onrender.com";

/* ═══════════════════════════════════════════
   STOCK DB (프론트 로컬 — 종목명 즉시 표시용)
═══════════════════════════════════════════ */
const STOCK_DB = {
  "005930":{n:"삼성전자",m:"KOSPI"},"000660":{n:"SK하이닉스",m:"KOSPI"},
  "005380":{n:"현대자동차",m:"KOSPI"},"000270":{n:"기아",m:"KOSPI"},
  "035420":{n:"NAVER",m:"KOSPI"},"035720":{n:"카카오",m:"KOSPI"},
  "051910":{n:"LG화학",m:"KOSPI"},"068270":{n:"셀트리온",m:"KOSPI"},
  "207940":{n:"삼성바이오로직스",m:"KOSPI"},"373220":{n:"LG에너지솔루션",m:"KOSPI"},
  "003670":{n:"포스코홀딩스",m:"KOSPI"},"096770":{n:"SK이노베이션",m:"KOSPI"},
  "028260":{n:"삼성물산",m:"KOSPI"},"066570":{n:"LG전자",m:"KOSPI"},
  "034730":{n:"SK",m:"KOSPI"},"017670":{n:"SK텔레콤",m:"KOSPI"},
  "030200":{n:"KT",m:"KOSPI"},"105560":{n:"KB금융",m:"KOSPI"},
  "055550":{n:"신한지주",m:"KOSPI"},"086790":{n:"하나금융지주",m:"KOSPI"},
  "316140":{n:"우리금융지주",m:"KOSPI"},"009540":{n:"HD한국조선해양",m:"KOSPI"},
  "010140":{n:"삼성중공업",m:"KOSPI"},"042660":{n:"한화오션",m:"KOSPI"},
  "011200":{n:"HMM",m:"KOSPI"},"006400":{n:"삼성SDI",m:"KOSPI"},
  "011070":{n:"LG이노텍",m:"KOSPI"},"009150":{n:"삼성전기",m:"KOSPI"},
  "352820":{n:"하이브",m:"KOSPI"},"259960":{n:"크래프톤",m:"KOSPI"},
  "251270":{n:"넷마블",m:"KOSPI"},"036570":{n:"엔씨소프트",m:"KOSPI"},
  "200130":{n:"카카오페이",m:"KOSPI"},"377300":{n:"카카오뱅크",m:"KOSPI"},
  "012450":{n:"한화에어로스페이스",m:"KOSPI"},"047810":{n:"한국항공우주",m:"KOSPI"},
  "003490":{n:"대한항공",m:"KOSPI"},"090430":{n:"아모레퍼시픽",m:"KOSPI"},
  "267260":{n:"HD현대일렉트릭",m:"KOSPI"},"329180":{n:"HD현대중공업",m:"KOSPI"},
  "247540":{n:"에코프로비엠",m:"KOSDAQ"},"086520":{n:"에코프로",m:"KOSDAQ"},
  "196170":{n:"알테오젠",m:"KOSDAQ"},"041510":{n:"에스엠",m:"KOSDAQ"},
  "112040":{n:"위메이드",m:"KOSDAQ"},"263750":{n:"펄어비스",m:"KOSDAQ"},
  "293490":{n:"카카오게임즈",m:"KOSDAQ"},"035900":{n:"JYP Ent",m:"KOSDAQ"},
  "122870":{n:"와이지엔터테인먼트",m:"KOSDAQ"},"145020":{n:"휴젤",m:"KOSDAQ"},
  "214150":{n:"클래시스",m:"KOSDAQ"},"141080":{n:"레고켐바이오",m:"KOSDAQ"},
  "096530":{n:"씨젠",m:"KOSDAQ"},"214180":{n:"파마리서치",m:"KOSDAQ"},
};

const localLookup = (code) => {
  const s = STOCK_DB[code];
  return s ? {code,name:s.n,market:s.m} : {code,name:null,market:"KOSPI"};
};
const searchLocal = (q) => {
  if (!q) return Object.entries(STOCK_DB).slice(0,40).map(([c,v])=>({code:c,name:v.n,market:v.m}));
  const lq=q.toLowerCase();
  return Object.entries(STOCK_DB).filter(([c,v])=>c.includes(lq)||v.n.toLowerCase().includes(lq))
    .slice(0,40).map(([c,v])=>({code:c,name:v.n,market:v.m}));
};

/* ═══════════════════════════════════════════
   API CALLS
═══════════════════════════════════════════ */
async function apiShorting(ticker,from,to){
  const res = await fetch(`${API}/api/shorting?ticker=${ticker}&from_date=${from}&to_date=${to}`);
  if(!res.ok){ const e=await res.json().catch(()=>({})); throw new Error(e.detail||`HTTP ${res.status}`); }
  return res.json();
}
async function apiStocks(){
  try{ const r=await fetch(`${API}/api/stocks`); return r.ok?r.json():[] }catch{ return []; }
}

/* ═══════════════════════════════════════════
   CLAUDE AI
═══════════════════════════════════════════ */
async function callAI(data){
  const {info,last,priceChg,avgShortRatio,shortBalRatio,lendBalRatio,signals,period,series}=data;
  const recent=(series||[]).slice(-10);
  const fmt=n=>(n!=null?Math.round(n).toLocaleString("ko-KR"):"-");
  const fmtP=n=>(n>=0?"+":"")+Number(n).toFixed(2)+"%";
  const prompt=`당신은 한국 주식시장 공매도 전문 애널리스트입니다.

## 분석 대상
- 종목: ${info.name} (${info.code}) / ${info.market}
- 기간: ${period.from} ~ ${period.to} (${period.days}거래일)

## 핵심 지표 (실제 KRX 데이터)
- 종가: ₩${fmt(last?.close)} / 공매도 평균단가: ₩${fmt(last?.shortAvg)}
- 스프레드: ${fmtP(last?.spread||0)} / 평균공매도비율: ${avgShortRatio}%
- 공매도잔고비율: ${shortBalRatio}% / 대차잔고비율: ${lendBalRatio}%
- 신호감지: ${signals?.length}회

## 최근 10거래일 (날짜|종가|공매도평균가|스프레드|공매도수량)
${recent.map(s=>`${s.fullDate}|${fmt(s.close)}|${fmt(s.shortAvg)}|${fmtP(s.spread)}|${fmt(s.shortVol)}`).join("\n")}

다음 4항목을 각 2~3문장으로 분석:
1. **공매도 포지션 현황** - 현재 포지션 상태와 손익 추정
2. **스프레드 패턴 해석** - 추이의 시사점
3. **주요 리스크 및 기회** - 투자자 주의사항
4. **종합 의견** - 한 줄 요약

투자 권유 없이 사실 기반 분석만.`;

  const res=await fetch("https://api.anthropic.com/v1/messages",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:1000,
      messages:[{role:"user",content:prompt}]})
  });
  const json=await res.json();
  if(json.error)throw new Error(json.error.message);
  return json.content?.map(c=>c.text||"").join("")||"";
}

/* ═══════════════════════════════════════════
   HELPERS & TOKENS
═══════════════════════════════════════════ */
const fmt    = n => (n!=null?Math.round(n).toLocaleString("ko-KR"):"-");
const fmtK   = n => n>=1e8?(n/1e8).toFixed(1)+"억":n>=1e4?(n/1e4).toFixed(1)+"만":fmt(n);
const fmtPct = n => (n>=0?"+":"")+Number(n).toFixed(2)+"%";
const todayStr  = ()=>new Date().toISOString().slice(0,10);
const nDaysAgo  = d=>new Date(Date.now()-d*86400000).toISOString().slice(0,10);

const C={bg:"#080e1a",panel:"#0d1828",border:"#1a3060",accent:"#2563eb",accentLt:"#3b82f6",
  text:"#c8d8f4",muted:"#4a6898",up:"#ef4444",dn:"#3b82f6",gold:"#f59e0b",green:"#10b981"};

const ANIM=`
  @keyframes krx-spin{to{transform:rotate(360deg)}}
  @keyframes krx-pulse{0%,100%{opacity:.3}50%{opacity:.8}}
  @keyframes krx-fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
  .krx-fade{animation:krx-fade .35s ease both}
  input[type="date"]::-webkit-calendar-picker-indicator{filter:invert(.6)}
`;

/* ═══════════════════════════════════════════
   UI ATOMS
═══════════════════════════════════════════ */
const KTip=({active,payload,label})=>{
  if(!active||!payload?.length)return null;
  return(
    <div style={{background:"rgba(8,14,26,.97)",border:"1px solid #1e3a6e",borderRadius:10,padding:"10px 14px",fontSize:11,minWidth:150,boxShadow:"0 8px 32px rgba(0,0,0,.7)"}}>
      <div style={{fontWeight:800,color:"#7eb8ff",marginBottom:7}}>{label}</div>
      {payload.map((p,i)=>p.value!=null&&(
        <div key={i} style={{display:"flex",gap:8,alignItems:"center",marginBottom:3}}>
          <span style={{width:7,height:7,borderRadius:"50%",background:p.color,flexShrink:0}}/>
          <span style={{color:"#6a8ab5",flex:1}}>{p.name}</span>
          <span style={{color:"#e2eeff",fontWeight:700}}>
            {typeof p.value==="number"&&Math.abs(p.value)>100?fmt(Math.round(p.value))
              :typeof p.value==="number"?p.value.toFixed(2)+(p.name.includes("스프레드")||p.name.includes("%")?"%":"")
              :p.value}
          </span>
        </div>
      ))}
    </div>
  );
};

const StatCard=({label,value,sub,accent})=>(
  <div style={{background:"linear-gradient(135deg,#0d1828,#0a1520)",border:"1px solid #1a3060",borderRadius:12,padding:"14px 16px",display:"flex",flexDirection:"column",gap:4}}>
    <div style={{fontSize:10,color:C.muted,letterSpacing:.8,fontWeight:600}}>{label}</div>
    <div style={{fontSize:18,fontWeight:800,color:accent||"#e2eeff",lineHeight:1.2}}>{value}</div>
    {sub&&<div style={{fontSize:10,color:C.muted,marginTop:2}}>{sub}</div>}
  </div>
);

const Badge=({children,color="#7eb8ff",bg="#0d1f4a"})=>(
  <span style={{background:bg,color,fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:5,letterSpacing:.5,border:`1px solid ${color}33`}}>{children}</span>
);

const RatioBar=({label,value,max=10,color="#2563eb"})=>(
  <div style={{marginBottom:13}}>
    <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
      <span style={{fontSize:11,color:C.muted}}>{label}</span>
      <span style={{fontSize:12,fontWeight:700,color}}>{value}%</span>
    </div>
    <div style={{background:"#0d1828",borderRadius:4,height:6,overflow:"hidden"}}>
      <div style={{width:`${Math.min((value/max)*100,100)}%`,height:"100%",borderRadius:4,background:`linear-gradient(90deg,${color}88,${color})`,transition:"width 1.2s cubic-bezier(.4,0,.2,1)"}}/>
    </div>
  </div>
);

const SigBadge=({type})=>{
  const m={"고신뢰":{bg:"#0a2e1a",c:"#4caf80",b:"#1a5a30"},"관찰":{bg:"#1a2e0a",c:"#8bc34a",b:"#3a5a1a"},"경계":{bg:"#0a1e3a",c:"#4fc3f7",b:"#1a4a7a"}}[type]||{bg:"#1a1a2e",c:"#9e9ef7",b:"#3a3a7a"};
  return <span style={{background:m.bg,color:m.c,border:`1px solid ${m.b}`,fontSize:10,fontWeight:700,padding:"3px 9px",borderRadius:5}}>{type} 구간</span>;
};

const Spin=({size=20})=>(
  <div style={{width:size,height:size,borderRadius:"50%",border:`${size<20?2:3}px solid #1a3060`,borderTopColor:C.accentLt,animation:"krx-spin .8s linear infinite",flexShrink:0}}/>
);

/* ═══════════════════════════════════════════
   APP
═══════════════════════════════════════════ */
export default function App(){
  const [code,   setCode]   = useState("005380");
  const [live,   setLive]   = useState(localLookup("005380"));
  const [from,   setFrom]   = useState("2026-01-01");
  const [to,     setTo]     = useState(todayStr());
  const [data,   setData]   = useState(null);
  const [loading,setLoading]= useState(false);
  const [err,    setErr]    = useState("");
  const [tab,    setTab]    = useState("overview");
  const [aiText, setAiText] = useState("");
  const [aiLoad, setAiLoad] = useState(false);
  const [search, setSearch] = useState(false);
  const [searchQ,setSearchQ]= useState("");
  const [stocks, setStocks] = useState([]);
  const [showMA, setShowMA] = useState(true);
  const [isReal, setIsReal] = useState(false);

  // 종목 리스트 로드
  useEffect(()=>{apiStocks().then(s=>{ if(s.length) setStocks(s); });},[]);

  // 코드 → 즉시 종목명
  useEffect(()=>{
    if(code.length===6) setLive(localLookup(code));
    else setLive({code,name:null,market:""});
  },[code]);

  // 데이터 조회
  const doSearch = useCallback(async(c=code,f=from,t=to)=>{
    if(c.length!==6)return;
    setLoading(true); setErr(""); setAiText("");
    try{
      const d = await apiShorting(c,f,t);
      setData(d);
      setIsReal(!!d._real);
      if(!d._real) setErr("⚠️ 백엔드가 Mock 데이터를 반환했습니다. Render 슬립 해제 후 재시도하세요.");
    }catch(e){
      setErr(`조회 실패: ${e.message}\n백엔드 서버를 확인해주세요.`);
    }finally{ setLoading(false); }
  },[code,from,to]);

  useEffect(()=>{ doSearch(); },[]);

  const doAI = async()=>{
    if(!data)return;
    setAiLoad(true); setAiText("");
    try{ setAiText(await callAI(data)); }
    catch(e){ setAiText(`⚠️ ${e.message}`); }
    finally{ setAiLoad(false); }
  };

  const pick=(s)=>{ setCode(s.code); setLive(s); setSearch(false); setSearchQ(""); doSearch(s.code,from,to); };
  const quick=(d)=>{ const f=nDaysAgo(d),t=todayStr(); setFrom(f); setTo(t); doSearch(code,f,t); };

  const series  = data?.series  ?? [];
  const signals = data?.signals ?? [];
  const last    = data?.last;
  const highSig = signals.filter(s=>s.signalType==="고신뢰");
  const watchSig= signals.filter(s=>s.signalType==="관찰");
  const boundSig= signals.filter(s=>s.signalType==="경계");
  const xInt    = Math.max(1,Math.floor(series.length/6));

  const codeValid = code.length===6;
  const codeKnown = codeValid && !!live.name;
  const bordCol   = !codeValid?"#1e3a6e":codeKnown?"#10b981":"#f59e0b";
  const hintCol   = codeKnown?"#10b981":"#f59e0b";
  const hint      = !codeValid?"":codeKnown?`✓ ${live.name}  (${live.market})`:"⚠ DB 미등록 — 조회 가능";

  const S={
    root:{fontFamily:"'Apple SD Gothic Neo','Malgun Gothic',sans-serif",background:C.bg,minHeight:"100vh",color:C.text,maxWidth:480,margin:"0 auto"},
    hdr:{background:"linear-gradient(180deg,#0d1f45,#080e1a)",borderBottom:`1px solid ${C.border}`,position:"sticky",top:0,zIndex:50},
    iWrap:{padding:"12px 14px 10px",borderBottom:`1px solid ${C.border}`},
    iRow:{display:"flex",gap:8,alignItems:"flex-start",marginBottom:4},
    cBox:{flex:1},
    cIn:{width:"100%",background:"#060c18",border:`1px solid ${bordCol}`,borderRadius:9,color:C.text,padding:"11px 14px",fontSize:16,fontWeight:700,letterSpacing:2,outline:"none",transition:"border-color .2s"},
    hint:{fontSize:10,fontWeight:600,color:hintCol,marginTop:5,paddingLeft:2,minHeight:15},
    iBtn:{background:"#0d1828",border:`1px solid ${C.border}`,color:C.text,borderRadius:9,padding:"11px 13px",fontSize:18,cursor:"pointer",flexShrink:0},
    goBtn:{background:"linear-gradient(135deg,#1d4ed8,#1e40af)",color:"#fff",border:"none",borderRadius:9,padding:"11px 18px",fontSize:13,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap",display:"flex",alignItems:"center",gap:6,flexShrink:0,boxShadow:"0 4px 14px rgba(29,78,216,.4)"},
    dRow:{display:"flex",gap:8,alignItems:"center",marginTop:10},
    dIn:{flex:1,background:"#060c18",border:`1px solid #1e3a6e`,borderRadius:9,color:C.text,padding:"8px 10px",fontSize:12,outline:"none"},
    hInfo:{padding:"10px 16px 10px"},
    hMeta:{display:"flex",gap:6,flexWrap:"wrap",marginBottom:5},
    hTitle:{fontSize:16,fontWeight:800,color:"#e8f4ff"},
    hSub:{fontSize:11,color:C.muted,marginTop:2},
    tabBar:{display:"flex",background:"#060c18",borderBottom:`1px solid ${C.border}`},
    tab:(a)=>({flex:1,padding:"10px 0",textAlign:"center",fontSize:11,fontWeight:a?700:400,color:a?"#7eb8ff":C.muted,borderBottom:a?"2px solid #2563eb":"2px solid transparent",cursor:"pointer",background:"none",border:"none",outline:"none"}),
    overlay:{position:"fixed",inset:0,background:"rgba(5,10,20,.97)",zIndex:100,display:"flex",flexDirection:"column"},
    ovH:{padding:"14px",borderBottom:`1px solid ${C.border}`,display:"flex",gap:10,alignItems:"center"},
    ovIn:{flex:1,background:"#0d1828",border:`1px solid ${C.border}`,borderRadius:10,color:C.text,padding:"10px 14px",fontSize:14,outline:"none"},
    sec:{margin:"12px 14px 0",background:C.panel,borderRadius:14,border:`1px solid ${C.border}`,overflow:"hidden"},
    sH:{padding:"11px 16px 9px",borderBottom:"1px solid #111f38",display:"flex",alignItems:"center",justifyContent:"space-between"},
    sT:{fontSize:11,fontWeight:700,color:"#7eb8ff",letterSpacing:.8},
    sS:{fontSize:10,color:C.muted},
    tog:(a)=>({fontSize:11,padding:"5px 13px",borderRadius:20,cursor:"pointer",border:`1px solid ${a?"#2563eb":"#1a3060"}`,background:a?"rgba(37,99,235,.2)":"transparent",color:a?"#7eb8ff":C.muted,fontWeight:a?700:400}),
    sigItem:{padding:"13px 16px",borderBottom:"1px solid #0f1e35"},
    sigRow:{display:"flex",justifyContent:"space-between",alignItems:"flex-start"},
    aiBox:{padding:"14px 16px",background:"linear-gradient(135deg,#080e20,#0a1530)"},
    loader:{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"80px 0",gap:16},
  };

  const srchList = search ? searchLocal(searchQ) : [];

  return(
    <div style={S.root}>
      <style>{ANIM}</style>

      {/* 검색 오버레이 */}
      {search&&(
        <div style={S.overlay}>
          <div style={S.ovH}>
            <input style={S.ovIn} placeholder="종목코드 또는 종목명..." value={searchQ} onChange={e=>setSearchQ(e.target.value)} autoFocus/>
            <button style={{...S.iBtn,fontSize:13,padding:"10px 14px"}} onClick={()=>{setSearch(false);setSearchQ("")}}>✕</button>
          </div>
          <div style={{overflowY:"auto",flex:1}}>
            {srchList.map(s=>(
              <div key={s.code} style={{padding:"12px 16px",borderBottom:"1px solid #0f1e35",display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer"}} onClick={()=>pick(s)}>
                <div>
                  <div style={{fontSize:14,fontWeight:700,color:"#e2eeff"}}>{s.name}</div>
                  <div style={{fontSize:11,color:C.muted,marginTop:2,letterSpacing:1}}>{s.code}</div>
                </div>
                <Badge color={s.market==="KOSPI"?"#f59e0b":"#10b981"} bg={s.market==="KOSPI"?"#1a1500":"#001a10"}>{s.market}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HEADER */}
      <div style={S.hdr}>
        <div style={S.iWrap}>
          <div style={S.iRow}>
            <div style={S.cBox}>
              <input style={S.cIn} value={code} maxLength={6} placeholder="종목코드 6자리"
                onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))}
                onKeyDown={e=>e.key==="Enter"&&doSearch()}/>
              <div style={S.hint}>{hint}</div>
            </div>
            <button style={S.iBtn} onClick={()=>setSearch(true)}>🔍</button>
            <button style={S.goBtn} onClick={()=>doSearch()} disabled={loading}>
              {loading?<Spin size={14}/>:"조회"}
            </button>
          </div>
          <div style={S.dRow}>
            <input type="date" style={S.dIn} value={from} onChange={e=>setFrom(e.target.value)}/>
            <span style={{color:C.muted,fontSize:12}}>~</span>
            <input type="date" style={S.dIn} value={to} onChange={e=>setTo(e.target.value)}/>
          </div>
        </div>

        {data&&(
          <div style={S.hInfo}>
            <div style={S.hMeta}>
              <Badge>KRX:{data.info.code}</Badge>
              <Badge color={data.info.market==="KOSPI"?"#f59e0b":"#10b981"} bg={data.info.market==="KOSPI"?"#1a1500":"#001a10"}>{data.info.market}</Badge>
              <Badge color={isReal?"#10b981":"#f59e0b"} bg={isReal?"#001a10":"#1a1000"}>{isReal?"✅ 실제KRX":"⚠️ Mock"}</Badge>
            </div>
            <div style={S.hTitle}>{data.info.name} — 공매도 분석</div>
            <div style={S.hSub}>{data.period.from} ~ {data.period.to} · {data.period.days}거래일</div>
          </div>
        )}

        <div style={S.tabBar}>
          {[{id:"overview",l:"종목 개요"},{id:"chart",l:"차트"},{id:"signal",l:`신호 ${signals.length}`},{id:"ai",l:"AI 분석"}].map(t=>(
            <button key={t.id} style={S.tab(tab===t.id)} onClick={()=>setTab(t.id)}>{t.l}</button>
          ))}
        </div>
      </div>

      {/* 에러 */}
      {err&&<div style={{margin:"10px 14px 0",background:"#1a0d00",border:"1px solid #5a3000",borderRadius:10,padding:"10px 14px",fontSize:11,color:"#f59e0b",whiteSpace:"pre-wrap"}}>{err}</div>}

      {loading&&<div style={S.loader}><Spin size={36}/><div style={{fontSize:13,color:C.muted}}>KRX 실제 데이터 조회 중...</div><div style={{fontSize:11,color:"#2a4060"}}>pykrx → KRX 공식 데이터</div></div>}

      {/* ── OVERVIEW ── */}
      {!loading&&data&&tab==="overview"&&(
        <div className="krx-fade" style={{paddingBottom:32}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,padding:"14px 14px 0"}}>
            <StatCard label="현재 종가" value={`₩${fmt(last?.close)}`} sub={`기간 ${fmtPct(data.priceChg||0)}`} accent={(data.priceChg||0)>=0?C.up:C.dn}/>
            <StatCard label="공매도 평균단가" value={`₩${fmt(last?.shortAvg)}`} sub={`스프레드 ${fmtPct(last?.spread||0)}`} accent={(last?.spread||0)>=0?C.gold:C.dn}/>
            <StatCard label="공매도잔고비율" value={`${data.shortBalRatio}%`} sub="KRX 공시 기준" accent="#a78bfa"/>
            <StatCard label="대차잔고비율" value={`${data.lendBalRatio}%`} sub="대차/상장주식수" accent={C.gold}/>
          </div>
          <div style={S.sec}>
            <div style={S.sH}><span style={S.sT}>잔고 비율</span></div>
            <div style={{padding:"14px 16px"}}>
              <RatioBar label="공매도잔고비율" value={data.shortBalRatio} max={5} color="#a78bfa"/>
              <RatioBar label="대차잔고비율" value={data.lendBalRatio} max={15} color={C.gold}/>
              <RatioBar label="평균 공매도비율(거래량 대비)" value={+(data.avgShortRatio||0).toFixed(2)} max={20} color={C.accentLt}/>
            </div>
          </div>
          <div style={S.sec}>
            <div style={S.sH}><span style={S.sT}>종목 상세</span><span style={S.sS}>{isReal?"실제 KRX":"Mock"}</span></div>
            <div style={{padding:"4px 0 8px"}}>
              {[["종목명",data.info.name],["코드",data.info.code],["시장",data.info.market],
                ["기간",`${data.period.from} ~ ${data.period.to}`],["거래일",`${data.period.days}일`],
                ["종가",`₩${fmt(last?.close)}`],["공매도평균단가",`₩${fmt(last?.shortAvg)}`],
                ["스프레드",fmtPct(last?.spread||0)],["공매도수량",`${fmt(last?.shortVol)}주`],
                ["대차잔고",`${fmtK(last?.lendBal||0)}주`],["총공매도",`${fmtK(data.totalShortVol)}주`],
                ["신호",`${signals.length}회`],
              ].map(([k,v],i)=>(
                <div key={k} style={{display:"flex",justifyContent:"space-between",padding:"8px 16px",background:i%2?"rgba(255,255,255,.02)":"transparent",borderBottom:"1px solid #0a1520"}}>
                  <span style={{fontSize:12,color:C.muted}}>{k}</span>
                  <span style={{fontSize:13,fontWeight:600,color:"#c8d8f4"}}>{v}</span>
                </div>
              ))}
            </div>
          </div>
          <div style={S.sec}>
            <div style={S.sH}><span style={S.sT}>기간 빠른 선택</span></div>
            <div style={{display:"flex",gap:8,padding:"12px 14px",flexWrap:"wrap"}}>
              {[[30,"1개월"],[90,"3개월"],[180,"6개월"],[365,"1년"],[730,"2년"]].map(([d,l])=>(
                <button key={l} onClick={()=>quick(d)}
                  style={{fontSize:12,padding:"7px 16px",borderRadius:20,cursor:"pointer",border:`1px solid ${C.border}`,background:"#0d1828",color:C.text}}>{l}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── CHART ── */}
      {!loading&&data&&tab==="chart"&&(
        <div className="krx-fade" style={{paddingBottom:32}}>
          <div style={S.sec}>
            <div style={S.sH}><span style={S.sT}>종가 · 공매도평균가 · 수량</span></div>
            <div style={{padding:"8px 14px",borderBottom:"1px solid #111f38"}}>
              <button style={S.tog(showMA)} onClick={()=>setShowMA(v=>!v)}>5일 이동평균</button>
            </div>
            <div style={{padding:"10px 2px 8px"}}>
              <ResponsiveContainer width="100%" height={240}>
                <ComposedChart data={series} margin={{top:4,right:10,left:0,bottom:0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#0f1e35"/>
                  <XAxis dataKey="date" tick={{fontSize:9,fill:"#3a5880"}} interval={xInt}/>
                  <YAxis yAxisId="p" domain={["auto","auto"]} tick={{fontSize:9,fill:"#3a5880"}} width={60} tickFormatter={v=>v>=10000?(v/10000).toFixed(0)+"만":fmt(v)}/>
                  <YAxis yAxisId="v" orientation="right" tick={{fontSize:9,fill:"#3a5880"}} width={38} tickFormatter={v=>(v/1000).toFixed(0)+"K"}/>
                  <Tooltip content={<KTip/>}/>
                  <Legend wrapperStyle={{fontSize:10,color:"#4a6898",paddingTop:4}}/>
                  <Bar yAxisId="v" dataKey="shortVol" name="공매도수량" fill="#1e3a6e" opacity={.7} radius={[2,2,0,0]}/>
                  <Line yAxisId="p" type="monotone" dataKey="close" name="종가" stroke="#4fc3f7" dot={false} strokeWidth={2}/>
                  <Line yAxisId="p" type="monotone" dataKey="shortAvg" name="공매도평균가" stroke="#f59e0b" dot={false} strokeWidth={1.5} strokeDasharray="5 3"/>
                  {showMA&&<Line yAxisId="p" type="monotone" dataKey="ma5Short" name="5일평균" stroke="#ef4444" dot={false} strokeWidth={1.5}/>}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div style={S.sec}>
            <div style={S.sH}><span style={S.sT}>스프레드 % (공매도평균가−종가)</span><span style={S.sS}>양수=공매도우위</span></div>
            <div style={{padding:"10px 2px 8px"}}>
              <ResponsiveContainer width="100%" height={170}>
                <ComposedChart data={series} margin={{top:4,right:10,left:0,bottom:0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#0f1e35"/>
                  <XAxis dataKey="date" tick={{fontSize:9,fill:"#3a5880"}} interval={xInt}/>
                  <YAxis tick={{fontSize:9,fill:"#3a5880"}} width={42} tickFormatter={v=>v.toFixed(1)+"%"}/>
                  <Tooltip content={<KTip/>}/>
                  <ReferenceLine y={0} stroke="#2a4070" strokeDasharray="4 2"/>
                  <defs><linearGradient id="spUp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f59e0b" stopOpacity={.5}/><stop offset="100%" stopColor="#f59e0b" stopOpacity={0}/></linearGradient></defs>
                  <Area type="monotone" dataKey="spread" name="스프레드%" stroke="#f59e0b" fill="url(#spUp)" strokeWidth={1.5} dot={false}/>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div style={{padding:"0 16px 12px",fontSize:11,color:C.muted,lineHeight:1.7}}>양수: 공매도 세력 평가손실 압박 / 음수: 공매도 수익 구간</div>
          </div>
          <div style={S.sec}>
            <div style={S.sH}><span style={S.sT}>일별 대차잔고량</span></div>
            <div style={{padding:"10px 2px 8px"}}>
              <ResponsiveContainer width="100%" height={150}>
                <ComposedChart data={series} margin={{top:4,right:10,left:0,bottom:0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#0f1e35"/>
                  <XAxis dataKey="date" tick={{fontSize:9,fill:"#3a5880"}} interval={xInt}/>
                  <YAxis tick={{fontSize:9,fill:"#3a5880"}} width={52} tickFormatter={v=>(v/1000).toFixed(0)+"K"}/>
                  <Tooltip content={<KTip/>}/>
                  <defs><linearGradient id="balG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1d4ed8" stopOpacity={.8}/><stop offset="100%" stopColor="#1d4ed8" stopOpacity={.1}/></linearGradient></defs>
                  <Area type="monotone" dataKey="lendBal" name="대차잔고" stroke="#3b82f6" fill="url(#balG)" strokeWidth={1.5} dot={false}/>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div style={S.sec}>
            <div style={S.sH}><span style={S.sT}>공매도수량 vs 종가 산점도</span><span style={S.sS}>🟡스프레드양수 🔵음수</span></div>
            <div style={{padding:"10px 2px 8px"}}>
              <ResponsiveContainer width="100%" height={170}>
                <ScatterChart margin={{top:4,right:10,left:0,bottom:0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#0f1e35"/>
                  <XAxis dataKey="shortVol" name="공매도수량" tick={{fontSize:9,fill:"#3a5880"}} tickFormatter={v=>(v/1000).toFixed(0)+"K"}/>
                  <YAxis dataKey="close" name="종가" tick={{fontSize:9,fill:"#3a5880"}} width={60} tickFormatter={v=>v>=10000?(v/10000).toFixed(0)+"만":v}/>
                  <Tooltip cursor={{strokeDasharray:"3 3"}} content={<KTip/>}/>
                  <Scatter data={series} name="종가/공매도량">
                    {series.map((s,i)=><Cell key={i} fill={s.spread>=0?"#f59e0b":"#3b82f6"} opacity={.65}/>)}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ── SIGNAL ── */}
      {!loading&&data&&tab==="signal"&&(
        <div className="krx-fade" style={{paddingBottom:32}}>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,padding:"14px 14px 0"}}>
            {[{l:"고신뢰",c:highSig.length,col:"#10b981",bg:"#001a10"},{l:"관찰",c:watchSig.length,col:"#8bc34a",bg:"#0a1400"},{l:"경계",c:boundSig.length,col:"#4fc3f7",bg:"#001428"}].map(g=>(
              <div key={g.l} style={{background:g.bg,border:`1px solid ${g.col}33`,borderRadius:12,padding:"12px 0",textAlign:"center"}}>
                <div style={{fontSize:24,fontWeight:800,color:g.col}}>{g.c}</div>
                <div style={{fontSize:10,color:"#5a7ab5",marginTop:2}}>{g.l} 구간</div>
              </div>
            ))}
          </div>
          {[{list:highSig,icon:"🏆",title:"고신뢰 압수 구간",desc:"공매도수량 65%↑ & 스프레드 +0.5% 이상"},
            {list:watchSig,icon:"👀",title:"관찰 구간",desc:null},
            {list:boundSig,icon:"⚠️",title:"경계 구간",desc:null}
          ].filter(g=>g.list.length>0).map(({list,icon,title,desc})=>(
            <div key={title} style={S.sec}>
              <div style={S.sH}><span style={S.sT}>{icon} {title}</span><span style={S.sS}>{list.length}개</span></div>
              {desc&&<div style={{padding:"8px 16px 4px",fontSize:11,color:C.muted,lineHeight:1.7}}>{desc}</div>}
              {list.slice(0,5).map((s,i)=>(
                <div key={i} style={{...S.sigItem,borderBottom:i<Math.min(list.length,5)-1?"1px solid #0f1e35":"none"}}>
                  <div style={{fontSize:10,color:C.muted,marginBottom:6,display:"flex",gap:8,alignItems:"center"}}>
                    <span>📅 {s.fullDate}</span><SigBadge type={s.signalType}/>
                  </div>
                  <div style={S.sigRow}>
                    <div>
                      <div style={{fontSize:14,fontWeight:700,color:"#e2eeff"}}>수량 {fmt(s.shortVol)}주</div>
                      <div style={{fontSize:11,color:C.muted,marginTop:3}}>종가 ₩{fmt(s.close)} · 공매도평균 ₩{fmt(s.shortAvg)}</div>
                    </div>
                    <div style={{textAlign:"right"}}>
                      <div style={{fontSize:14,fontWeight:800,color:s.spread>=0?C.gold:C.dn}}>{fmtPct(s.spread)}</div>
                      <div style={{fontSize:10,color:C.muted,marginTop:2}}>스프레드</div>
                    </div>
                  </div>
                </div>
              ))}
              {list.length>5&&<div style={{padding:"10px 16px",fontSize:11,color:C.muted,textAlign:"center"}}>+ {list.length-5}개 더</div>}
            </div>
          ))}
          {signals.length===0&&<div style={{textAlign:"center",padding:"60px 20px",color:C.muted,fontSize:14}}>해당 기간 신호 없음</div>}
        </div>
      )}

      {/* ── AI ── */}
      {!loading&&data&&tab==="ai"&&(
        <div className="krx-fade" style={{paddingBottom:32}}>
          <div style={S.sec}>
            <div style={S.sH}><span style={S.sT}>🤖 Claude AI 공매도 분석</span></div>
            <div style={{padding:"14px 16px"}}>
              <div style={{fontSize:12,color:C.muted,lineHeight:1.7,marginBottom:14,background:"#060c18",borderRadius:9,padding:"10px 14px",border:"1px solid #0f1e35"}}>
                {isReal?"✅ 실제 KRX 데이터 기반 분석":"⚠️ Mock 데이터 기반 분석 (실제 데이터 아님)"}<br/>
                <strong style={{color:"#7eb8ff"}}>투자 권유가 아닌 참고 분석입니다.</strong>
              </div>
              <button onClick={doAI} disabled={aiLoad}
                style={{width:"100%",background:aiLoad?"#0d1828":"linear-gradient(135deg,#1d4ed8,#7c3aed)",border:`1px solid ${aiLoad?"#1a3060":"#3b82f6"}`,color:"#fff",borderRadius:10,padding:"13px 0",fontSize:14,fontWeight:700,cursor:aiLoad?"not-allowed":"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:10,boxShadow:aiLoad?"none":"0 4px 20px rgba(29,78,216,.35)"}}>
                {aiLoad?<><Spin size={14}/>AI 분석 중...</>:aiText?"🔄 다시 분석":"✨ AI 분석 시작"}
              </button>
            </div>
            {aiLoad&&<div style={{...S.aiBox,borderTop:"1px solid #0f1e35"}}>{[80,65,90,55,70].map((w,i)=><div key={i} style={{height:11,borderRadius:6,marginBottom:10,background:"#0f1e35",width:`${w}%`,animation:`krx-pulse ${.8+i*.15}s ease-in-out infinite`}}/>)}</div>}
            {aiText&&!aiLoad&&(
              <div style={{...S.aiBox,borderTop:"1px solid #0f1e35"}} className="krx-fade">
                <div style={{fontSize:10,color:"#3a5880",marginBottom:12,display:"flex",alignItems:"center",gap:6}}>
                  <span style={{width:6,height:6,borderRadius:"50%",background:C.green,display:"inline-block"}}/>
                  Claude Sonnet · {new Date().toLocaleString("ko-KR")}
                </div>
                <div style={{fontSize:12,lineHeight:1.9,color:"#b0c8e8",whiteSpace:"pre-wrap"}}>{aiText}</div>
                <div style={{marginTop:16,padding:"10px 14px",background:"#060c18",borderRadius:8,border:"1px solid #1a2d4a",fontSize:11,color:"#3a5880",lineHeight:1.6}}>⚠️ AI 생성 참고 자료입니다. 투자 결정의 책임은 본인에게 있습니다.</div>
              </div>
            )}
          </div>
        </div>
      )}

      <div style={{textAlign:"center",padding:"24px 16px 8px",fontSize:10,color:"#1e3060",lineHeight:1.9}}>
        데이터: KRX 개별종목 공매도 종합정보<br/>⚠️ 투자 판단의 책임은 본인에게 있습니다
      </div>
    </div>
  );
}
