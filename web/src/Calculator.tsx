import {useEffect,useRef,useState} from 'react'
import {Grid,Icon,Loading,Notice,useResource} from './common'
import {count,encodePlan,label,matched,money,pct,sign,study,symbols,type Band,type Lookup} from './model'
import {defaults,exactGrid,type Outcome,type Plan,type Source} from './engine'
import Wall from './Wall'

type Update=(p:Plan)=>void
type Field='amount'|'target'|'term'|'stocks'|'fee'
function Inputs({p,change,scaled}:{p:Plan,change:Update,scaled:boolean}){
 const spend=p.mode==='spend'
 const [bad,errors]=useState<Record<string,string>>({})
 const [draft,setDraft]=useState<Record<string,string>>({})
 const reset=(plan:Plan)=>{errors({});setDraft({});change(plan)}
 const field=(key:Field,title:string,unit:string,help:string,min:number,max:number,inc:number,range=false)=>{
  const formatted=key==='amount'||key==='target'?count(p[key]):String(p[key])
  const edit=(raw:string)=>{
    const value=Number(raw.replace(/,/g,'').trim())
    const error=!raw.trim()||!Number.isFinite(value)||value<min||value>max||(key==='term'&&!Number.isInteger(value))
     ?'Enter '+(key==='term'?'whole years ':'')+'from '+ count(min)+' to '+count(max)+'.':''
    setDraft(d=>({...d,[key]:raw}))
    errors(e=>({...e,[key]:error}))
    if(!error)change({...p,[key]:value})
  }
  const id='plan-'+key
  return <div className={'field '+(range?'with-slider':'')}>
   <label htmlFor={id}>{title}</label>
   <div className={'number-field '+(bad[key]?'invalid':'')}>
    <input id={id} inputMode={key==='term'?'numeric':'decimal'} autoComplete="off" spellCheck={false}
       value={draft[key]??formatted} aria-invalid={!!bad[key]} aria-describedby={id+'-hint'}
       onFocus={e=>{if(!bad[key])setDraft(d=>({...d,[key]:String(p[key])}));e.currentTarget.select()}}
       onChange={e=>edit(e.target.value)}
       onBlur={()=>{if(!bad[key])setDraft(d=>{const next={...d};delete next[key];return next})}}/>
    <span>{unit}</span></div>
   {range&&<input className="slider" aria-label={title+' slider'} type="range" min={min} max={max} step={inc} value={p[key]}
      style={{backgroundSize:((p[key]-min)/(max-min)*100)+'% 4px, 100% 4px'}}
      onChange={e=>{edit(e.target.value);setDraft(d=>{const next={...d};delete next[key];return next})}}/>}
   <span id={id+'-hint'} className={bad[key]?'error':'hint'}>{bad[key]||help}</span>
  </div>
 }
 return <section className="inputs surface" aria-label="Plan inputs" id="inputs" tabIndex={-1}>
    <div className="row-between"><h2>Your plan</h2>
    <button type="button" className="quiet reset" onClick={()=>reset({...defaults[p.mode]})}><Icon name="refresh" size={16}/> Reset</button></div>
    <div className="modes" role="group" aria-label="Plan type">{(['spend','save'] as const).map(mode=>
      <button type="button" aria-pressed={p.mode===mode} key={mode}
        onClick={()=>{if(mode!==p.mode)reset({...defaults[mode],currency:p.currency})}}>{label(defaults[mode])}</button>)}</div>
    {scaled&&<p className="fine scaled">Shared by ratio. These are example amounts at the same scale.</p>}
    <div className="money-fields">
     {field('amount',spend?'Savings today':'Yearly deposit',p.currency,spend?'Your opening balance.':'Paid at each year’s start.',.01,1e13,1)}
     {field('target',spend?'Yearly spending':'Target balance',p.currency,spend?pct(p.target/p.amount,2)+' of savings each year.':'Goal in today’s money.',.01,1e13,1)}
    </div>
    {field('term',spend?'Years to cover':'Years of saving','years',spend?'Withdraw at each year’s start.':'Contribute for this many years.',spend?10:5,40,1,true)}
    {field('stocks','Share in stocks','%',count(100-p.stocks)+'% in domestic government bonds.',0,100,1,true)}
    <div className="money-fields bottom-fields">
     {field('fee','Yearly fee','%','Charged on assets.',0,10,.01)}
     <div className="field"><label htmlFor="currency">Currency</label>
      <select id="currency" value={p.currency} onChange={e=>change({...p,currency:e.target.value})}>
       {symbols.map((s,i)=><option key={s} value={s}>{s} · {['Dollar','Euro','Pound','Yen','Won','Rupee'][i]}</option>)}</select>
      <span className="hint">Symbol only. No FX.</span>
     </div>
    </div>
    {study.gate[p.mode].gate&&<div className="field"><label htmlFor="scenario">Starting conditions</label>
     <select id="scenario" value={p.preset} onChange={e=>change({...p,preset:Number(e.target.value)})}>
       {['Typical','Expensive stocks, low yields','Cheap stocks, high yields'].map((s,i)=><option key={i} value={i}>{s}</option>)}
     </select><span className="hint">Hypothetical, using data through {study.origin}. Typical leaves the estimate unchanged.</span></div>}
    {Object.values(bad).some(Boolean)&&<p className="error" role="alert">The result keeps the last valid value for each highlighted field.</p>}
 </section>
}

function Track({row,compact=false}:{row?:Band,compact?:boolean}){
 if(!row)return <p>{study.language.no_horizon} The simulation is still available.</p>
 const lo=row.band*10
 if(!row.supported)return <p>{study.language.no_band} {count(row.n)} usable forecasts in {row.q} groups. {row.raw_n!==row.n&&count(row.raw_n)+' before filtering.'}</p>
 return <div className="track">
   <p>In the <b>{lo}–{lo+10}%</b> band, the average forecast was <b>{pct(row.forecast)}</b>.
   Plans worked <b>{pct(row.observed)}</b> of the time ({sign(row.gap_pp)} points).</p>
   <p className={compact?'fine':''}>{pct(row.range[0])} to {pct(row.range[1])} across {row.q} groups of starting years · {count(row.n)} questions.</p>
 </div>
}

function SavingRange({p,result,lookup}:{p:Plan,result:Outcome,lookup:Lookup}){
 const info=lookup.ranges[String(p.term)]
 if(p.mode!=='save')return null
 const adj=info?.latest??0
 const values=result.raw.map((x,i)=>money(p.amount*Math.exp(x+(i===0?-adj:adj)),p.currency))
 return <div className="saving"><div className="kicker">{info?'Adjusted':'Simulated'} middle 80% range · final balance</div>
  <strong className="mono">{values.join(' – ')}</strong>
  <p className="fine">{info?'Covered '+pct(info.adjusted.coverage)+' of '+count(info.adjusted.n)+' historical paths at '+p.term+' years. Across groups, '+pct(info.adjusted.coverage_range[0])+' to '+pct(info.adjusted.coverage_range[1])+'.':'Unadjusted. We have no coverage test for this term.'} Coverage can change.</p></div>
}

function Answer({p,result:r,lookup,updating}:{p:Plan,result:Outcome,lookup:Lookup,updating:boolean}){
 const n=Math.round(100*r.p)
 const record=matched(lookup.receipts,p,'HINDCAST',r.p)
 const gate=study.gate[p.mode]
 const jump=(id:string)=>{const el=document.getElementById(id);el?.focus({preventScroll:true});el?.scrollIntoView({block:'start'})}
 return <section aria-label="Hindcast forecast" className="surface answer" aria-busy={updating}>
   <div className="row-between"><div className="kicker blue">Hindcast estimate</div><span className="mono fine">{p.term} years · {count(p.stocks)}% stocks</span></div>
   <div className="freq">
    <div aria-live="polite" aria-atomic="true">
     <h2 className="frequency"><span className="sr">In approximately </span><span className="big">{n}</span> <span className="outof">of 100</span></h2>
     <p className="freq-caption">similar simulated histories {p.mode==='spend'?'funded every withdrawal.':'reached the goal.'}</p>
    </div>
    <div className="waffle" aria-hidden="true">{Array.from({length:100},(_,i)=><i key={i} className={i<n?'worked':'failed'}/>)}</div>
   </div>
   {(n===100||n===0)&&<p className="fine">Rounded to a whole number. Neither outcome is certain.</p>}
   <div className="mobile-plan"><p>{label(p)} · {money(p.amount,p.currency)} {p.mode==='spend'?'to start':'per year'} · {money(p.target,p.currency)} {p.mode==='spend'?'per year':'goal'}</p><button onClick={()=>jump('inputs')}>Edit plan <Icon name="down" size={16}/></button></div>
   <div className="track-panel">
     <h3><Icon name="book"/> How did similar forecasts hold up?</h3>
     <Track row={record} compact/>
     {record&&<p className="fine">All tested {p.mode==='spend'?'spending':'saving'} rules at {p.term} years. {exactGrid(p)?'Your rule is in the test grid.':'Your settings are outside the test grid.'}</p>}
   </div>
   <SavingRange p={p} result={r} lookup={lookup}/>
   <div className="compare">
     <div><span>Textbook calculator <small>US history, bell curve</small></span><b>{Math.round(100*r.us)} <span>of 100</span></b></div>
     <div><span>World history, replayed <small>Actual windows</small></span><b>{r.total?Math.round(100*r.worked/r.total):'—'} <span>of 100</span></b></div>
   </div>
   <div className="buttons"><button className="primary" onClick={()=>jump('receipt')}><Icon name="receipt"/> View receipt</button>
     <button className="secondary" onClick={()=>jump('history')}>Explore history <Icon name="down" size={16}/></button></div>
   <p className="fine gate-note">{gate.gate?study.language.gate_open:study.language.gate_closed} Based on 10,000 simulated paths.</p>
 </section>
}

function Receipt({p,r,lookup}:{p:Plan,r:Outcome,lookup:Lookup}){
 const [exact,include]=useState(false),[copied,setCopy]=useState('')
 const url=location.origin+location.pathname+'#/?'+encodePlan(p,exact)
 const copy=async()=>{try{await navigator.clipboard.writeText(url);setCopy('Link copied')}catch{setCopy('Select the link to copy it')}}
 return <section id="receipt" tabIndex={-1} className="receipt-wrap">
  <div className="receipt-notes">
   <div className="eyebrow">Your record</div>
   <h2>Take the evidence with you.</h2>
   <p>The history here covers a group of plans like yours. It cannot tell which history comes next.</p>
   <button className="primary" onClick={copy}><Icon name="copy"/> Copy link</button>
   <label className="check"><input type="checkbox" checked={exact} onChange={e=>{include(e.target.checked);setCopy('')}}/> Include exact amounts</label>
   <p className="fine">{exact?'Anyone with this link can read your amounts.':'Uses example amounts. The ratio, plan type, years, fee, stock share and currency are visible to anyone with the link.'}</p>
   <div aria-live="polite" className="blue">{copied}</div>
   {copied.startsWith('Select')&&<input aria-label="Plan link" value={url} readOnly onFocus={e=>e.target.select()}/>}
   <h3>Check these yourself</h3>
   <ul><li>Your actual fees and taxes</li><li>Other income and spending flexibility</li><li>Your holdings, including assets outside domestic stocks and bonds</li><li>The time you need to cover</li></ul>
  </div>
  <article className="receipt" aria-label="Hindcast receipt">
   <div className="ticket-header"><h3>HINDCAST RECEIPT</h3><span>{study.origin} / R6</span></div>
   <p>{label(p)} · {p.term} years · {p.stocks}% stocks · {p.fee}% annual fee</p>
   <p>{money(p.amount,p.currency)} {p.mode==='spend'?'to start':'each year'} · {money(p.target,p.currency)} {p.mode==='spend'?'spent yearly':'goal'}</p>
   {(['HINDCAST','USMC'] as const).map((key,i)=>{
     const value=i?r.us:r.p
     return <div className="receipt-part" key={key}><h4>{i?'Textbook · US history':'Hindcast'} <b>{pct(value)}</b></h4>
      <Track row={matched(lookup.receipts,p,key,value)}/></div>
   })}
   <p>Records pool overlapping {p.mode==='spend'?'spending':'saving'} forecasts at {p.term} years where tested. {exactGrid(p)?'Your rule is on the grid.':'Your rule is off the exact grid.'} Bands include their lower edge.</p>
   <div className="receipt-part"><h4>Historical comparisons</h4><Grid mini/></div>
   <div className="receipt-part"><h4>Three ways this can be wrong</h4>
     <ul><li>Prices and returns can change together.</li><li>The record omits some market closures.</li><li>Taxes or changing needs can alter the plan.</li></ul></div>
   <div className="receipt-part hashes">
    <a href={study.repo+'/tree/'+study.run.tag}>{study.run.tag} · {study.run.freeze_commit.slice(0,12)}</a>
    <details><summary>Full checksums</summary>Commit {study.run.freeze_commit}<br/>Data {study.run.data_sha256}<br/>Results {study.hash}</details>
    <Notice/>
   </div>
  </article>
 </section>
}

export default function Calculator({p,change,scaled}:{p:Plan,change:Update,scaled:boolean}){
 const {data:source,error}=useResource<Source>('returns')
 const lookup=useResource<Lookup>('bands')
 const worker=useRef<Worker|null>(null),seq=useRef(0)
 const [last,setLast]=useState<{p:Plan,r:Outcome}>(),[failed,fail]=useState('')
 useEffect(()=>{
   if(!source)return
   worker.current=new Worker(new URL('./sim.worker.ts',import.meta.url),{type:'module'})
   worker.current.onerror=()=>fail('The simulation could not finish.')
   return ()=>worker.current?.terminate()
 },[source])
 useEffect(()=>{
   if(!source||!worker.current)return
   const id=++seq.current
   worker.current.onmessage=({data})=>{if(id===data.id&&id===seq.current)setLast({p,r:data.outcome})}
   worker.current.postMessage({id,source:id===1?source:undefined,plan:p,gate:study.gate[p.mode]})
 },[p,source])
 return <>
  <header className="hero">
   <h1>Does 90% really mean <em>90%?</em></h1>
   <p>Check a money plan against history in {study.covered} countries. See what the odds would have meant for people starting in different years.</p>
  </header>
  <div className="calculator">
   {last&&lookup.data?<Answer p={last.p} result={last.r} lookup={lookup.data} updating={last.p!==p}/>:<Loading error={error||lookup.error||failed}/>}
    <Inputs p={p} change={change} scaled={scaled}/>
  </div>
  <div className="privacy"><span><Icon name="lock" size={16}/> Runs entirely in your browser. Nothing you type is sent to a server.</span><Notice/></div>
  {last&&lookup.data&&<><Wall p={last.p} result={last.r}/><Receipt p={last.p} r={last.r} lookup={lookup.data}/></>}
 </>
}
