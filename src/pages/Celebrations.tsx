import { useState } from 'react'
import { Link } from 'react-router-dom'
import { decorations, packItems, restaurants } from '../services/data'
import { Cart, recommend, rupees, total, useStored } from '../services/logic'
import { Field, MenuList, Modal, Row } from '../components/ui'
import { getRestaurantRecommendations } from '../services/recommendations'
import PartyOrderView from '../components/PartyOrderView'
import CafeDiscoveryView from '../components/CafeDiscoveryView'

const blank = { mode: '', step: 0, occasion: 'Birthday', date: '', time: '19:00', guests: 5, budget: 3000, perHead: 0, radius: 10, cuisine: 'Any', veg: false, packedOnly: false, decorOnly: false, notes: '', rid: '', food: 'shared', cart: {} as Cart, pack: ['Burger', 'Pastry', 'Cold drink', 'Two donuts', 'Chips'], decor: [] as string[], custom: '', slot: '', status: 'Estimate only', request: 'Not sent', why: '', sort: 'Recommended', splitNames: ['Aarav', 'Meera', 'Kabir'], chats: {} as Record<string, { me: boolean; text: string; at: string }[]> }

export default function Celebrations({ area }: { area: string }) {
  const [s, setS] = useStored('sc-event', blank)
  const [msg, setMsg] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [asking, setAsking] = useState(false)
  const [detailTab, setDetailTab] = useState<'Overview' | 'Menu' | 'Packages' | 'Services'>('Overview')
  const shift = area === 'Dayalbagh' ? 1.2 : area === 'Civil Lines' ? 2.5 : 0
  const slots = ['13:00', '17:00', '19:00', '21:00']
  const set = (p: Partial<typeof blank>) => setS(o => ({ ...o, ...p }))
  const edit = (p: Partial<typeof blank>) => set({ status: 'Estimate only', ...p })
  const party = s.mode === 'party'
  const budget = s.perHead > 0 ? Math.min(s.budget, s.perHead * s.guests) : s.budget
  const r = restaurants.find(x => x.id === s.rid)
  const ranked = getRestaurantRecommendations({ guests: s.guests, budget: Math.floor(budget / 1.05), radius: s.radius, cuisine: s.cuisine, vegetarian: s.veg, needsDecor: party && s.decorOnly, locationOffset: shift })
  const rankById = new Map(ranked.map((item, index) => [item.restaurant.id, { score: item.score, reasons: item.reasons }]))
  const estimate = (x: typeof restaurants[number]) => total(x.menu, recommend(x, s.guests, Math.floor(budget / 1.05), s.veg).cart)
  const matches = restaurants.map(x => ({ ...x, km: +(x.km + shift).toFixed(1) })).filter(x => `${x.name} ${x.cuisine}`.toLowerCase().includes(query.toLowerCase()) && (!['Freshers', 'Farewell'].includes(s.occasion) || x.seats >= 40) && x.km <= s.radius && x.seats >= s.guests && estimate(x) <= budget && (s.cuisine === 'Any' || x.cuisine === s.cuisine) && (!party || (x.events && (!s.packedOnly || x.packed) && (!s.decorOnly || x.decor))))
    .sort((a, b) => s.sort === 'Nearest' ? a.km - b.km : s.sort === 'Lowest cost' ? estimate(a) - estimate(b) : s.sort === 'Highest rating' ? b.rating - a.rating : (rankById.get(b.id)?.score || 0) - (rankById.get(a.id)?.score || 0))
  const packed = party && s.food === 'packed' && !!r?.packed
  const unit = packItems.filter(p => s.pack.includes(p[0])).reduce((a, p) => a + p[1], 0)
  const food = packed ? unit * s.guests : r ? total(r.menu, s.cart) : 0
  const deco = r?.decor ? decorations.filter(d => s.decor.includes(d.name)).reduce((a, d) => a + d.price, 0) : 0
  const fee = Math.round(food * 0.05), sum = food + deco + fee
  const chat = s.chats[s.rid] || []

  const send = (text: string) => {
    if (!text.trim() || !r) return
    const id = r.id, at = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const add = (me: boolean, t: string) => setS(o => ({ ...o, chats: { ...o.chats, [id]: [...(o.chats[id] || []), { me, text: t, at: at() }] } }))
    add(true, text); setMsg('')
    const q = text.toLowerCase()
    const reply = /decor|surprise|setup|cake/.test(q) ? (r.decor ? 'Yes, we can arrange that. Request accepted (demo).' : 'Sorry, we do not offer decorations.') : /pack/.test(q) ? (r.packed ? 'Packed meals are available.' : 'We do not do packed meals.') : /seat|guest|available|time/.test(q) ? `We can seat up to ${r.seats}. Please pick a slot.` : 'Thanks! We have noted this and can customise where possible.'
    setTimeout(() => add(false, reply), 700)
  }
  const sendRequest = () => {
    if (!r) return
    send(`Request: ${[...s.decor, s.custom].filter(Boolean).join(', ')} (decoration/surprise)`)
    set({ request: 'Pending' }); setTimeout(() => set({ request: r.decor ? 'Accepted' : 'Unavailable' }), 1500)
  }
  const openSplit = () => {
    const ids = s.splitNames.map((_, i) => `event-p${i + 1}`)
    localStorage.setItem('sc-split-title', JSON.stringify(`${s.occasion} · ${r?.name || 'Group Plan'}`))
    localStorage.setItem('sc-split-total', JSON.stringify(Math.round(sum)))
    localStorage.setItem('sc-split-participants', JSON.stringify(s.splitNames.map((name, i) => ({
      id: ids[i], name, organiser: i === 0, status: 'pending', paid: 0,
      custom: Math.round(sum / s.splitNames.length), percentage: 100 / s.splitNames.length,
    }))))
    const lines = packed
      ? packItems.filter(([name]) => s.pack.includes(name)).map(([name, price], index) => ({
        id: `event-pack-${index}`, name, price, qty: s.guests, assigned: ids,
      }))
      : r?.menu.filter(item => (s.cart[item.name] || 0) > 0).map((item, index) => ({
        id: `event-item-${index}`, name: item.name, price: item.price, qty: s.cart[item.name],
        assigned: ids,
      })) || []
    localStorage.setItem('sc-split-items', JSON.stringify(lines))
  }
  const num = (label: string, k: 'guests' | 'budget' | 'perHead' | 'radius') => <Field label={label}><input className="field" type="number" min={k === 'perHead' ? 0 : 1} value={s[k]} onChange={e => edit({ [k]: Math.max(0, +e.target.value) })} /></Field>
  const pickFrom = (label: string, k: 'occasion' | 'cuisine' | 'sort', opts: string[]) => <Field label={label}><select className="field" value={s[k]} onChange={e => edit({ [k]: e.target.value })}>{opts.map(o => <option key={o}>{o}</option>)}</select></Field>

  if (!s.mode) return (
    <div className="min-h-[calc(100vh-140px)] flex flex-col justify-center py-10 animate-in-up">
      {/* 1. Centered Hero Header */}
      <header className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-brand-soft px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-brand-dark">
          SWIGGY CELEBRATIONS
        </span>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-ink sm:text-4xl">
          What are we celebrating?
        </h1>
        <p className="mt-2 text-sm text-ink-secondary sm:text-base">
          Order bulk party packs to your hostel or discover the best campus cafés for a night out.
        </p>
      </header>

      {/* 2. Two Rich, Side-by-Side Choice Cards */}
      <div className="mx-auto mt-8 grid w-full max-w-5xl grid-cols-1 gap-6 md:grid-cols-2">
        {/* Card 1: Order for a Party */}
        <button
          type="button"
          onClick={() => setS({ ...blank, chats: s.chats, mode: 'party' })}
          className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white text-left shadow-card hover:-translate-y-1 hover:shadow-xl hover:border-orange-300 transition-all duration-200 cursor-pointer"
        >
          <div className="relative h-52 w-full overflow-hidden bg-surface-muted">
            <img
              src="/images/photos/pizza.jpg"
              alt="Party pizza and food spread"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
            <span className="absolute left-3.5 top-3.5 rounded-full bg-brand px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow">
              STAYING IN · DELIVERY
            </span>
          </div>

          <div className="flex flex-1 flex-col p-6">
            <h2 className="text-xl font-extrabold text-ink">Order for a Party</h2>
            <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
              Ready-made hostel party packs, AI combo planner, Treat Mode price masking, and instant bill splitting.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {['AI Party Planner', 'Group Offers', 'Treat Mode'].map(chip => (
                <span
                  key={chip}
                  className="rounded-full border border-line bg-canvas px-3 py-1 text-xs font-bold text-ink-secondary"
                >
                  {chip}
                </span>
              ))}
            </div>

            <div className="mt-auto pt-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft border border-brand-border px-4 py-2 text-xs font-extrabold text-brand-dark group-hover:bg-brand group-hover:text-white transition-colors">
                Browse Party Packs →
              </span>
            </div>
          </div>
        </button>

        {/* Card 2: Go to a Café / Restaurant */}
        <button
          type="button"
          onClick={() => setS({ ...blank, chats: s.chats, mode: 'cafe' })}
          className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white text-left shadow-card hover:-translate-y-1 hover:shadow-xl hover:border-orange-300 transition-all duration-200 cursor-pointer"
        >
          <div className="relative h-52 w-full overflow-hidden bg-surface-muted">
            <img
              src="/images/photos/cafe.jpg"
              alt="Aesthetic campus café with warm lighting"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
            <span className="absolute left-3.5 top-3.5 rounded-full bg-brand px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow">
              GOING OUT · ALL ARRANGEMENTS
            </span>
          </div>

          <div className="flex flex-1 flex-col p-6">
            <h2 className="text-xl font-extrabold text-ink">Go to a Café / Restaurant</h2>
            <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
              Book cafés &amp; restaurants for birthdays, dates, get-togethers &amp; outings—with decor, cake, and reserved seating arranged by the venue.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {['Birthdays & Dates', 'Decor & Cake', 'Group Get-Togethers'].map(chip => (
                <span
                  key={chip}
                  className="rounded-full border border-line bg-canvas px-3 py-1 text-xs font-bold text-ink-secondary"
                >
                  {chip}
                </span>
              ))}
            </div>

            <div className="mt-auto pt-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft border border-brand-border px-4 py-2 text-xs font-extrabold text-brand-dark group-hover:bg-brand group-hover:text-white transition-colors">
                Book a Celebration →
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* 3. Slim Quick-Occasion Strip */}
      <section className="mx-auto mt-8 max-w-3xl text-center">
        <p className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
          Popular campus occasions
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
          {[
            { label: '🎂 Birthday Setup', mode: 'cafe' as const },
            { label: '❤️ Date Night', mode: 'cafe' as const },
            { label: '🥂 Group Get-Together', mode: 'cafe' as const },
            { label: '🎉 Exam-Over Outing', mode: 'party' as const },
          ].map(item => (
            <button
              key={item.label}
              type="button"
              onClick={() => setS({ ...blank, chats: s.chats, mode: item.mode })}
              className="rounded-full border border-line bg-white px-4 py-2 text-xs font-bold text-ink shadow-card hover:border-brand hover:text-brand-dark transition cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="mt-4 text-xs font-medium text-ink-muted">
          Zero booking fees · Student discounts · Instant UPI Split
        </p>
      </section>
    </div>
  )

  if (party) return <PartyOrderView area={area} onBack={() => set({ mode: '' })} />
  if (s.mode === 'cafe') return <CafeDiscoveryView area={area} onBack={() => set({ mode: '' })} />

  return <div className="space-y-4">
    <div className="celebration-steps"><button className="btn2" onClick={() => set({ mode: '' })}>Start over</button>{['Event details', 'Venue discovery', 'Food & menu', 'Decor & extras', 'Split bill', 'Final summary'].map((t, i) => <button key={t} className={`step-button ${s.step === i ? 'active' : ''}`} disabled={i > s.step + 1 || (i > 1 && !r)} onClick={() => set({ step: i })}><span>{i + 1}</span>{t}</button>)}</div>

    {s.step === 0 && <form className="card grid3" onSubmit={e => { e.preventDefault(); set({ step: 1 }); setLoading(true); setTimeout(() => setLoading(false), 500) }}>
      {pickFrom('Occasion', 'occasion', ['Birthday', 'Freshers', 'Farewell', 'Club event', 'Society gathering', 'Date / anniversary', 'Group outing'])}
      <Field label="Date"><input required className="field" type="date" min={new Date().toLocaleDateString('en-CA')} value={s.date} onChange={e => edit({ date: e.target.value })} /></Field>
      <Field label="Time"><input required className="field" type="time" value={s.time} onChange={e => edit({ time: e.target.value })} /></Field>
      <Field label="Location (demo)"><input className="field" readOnly value={area} /></Field>
      {num('Guests', 'guests')}{num('Total budget (₹)', 'budget')}{num('Per person cap (optional)', 'perHead')}{num('Radius (km)', 'radius')}
      {pickFrom('Cuisine', 'cuisine', ['Any', ...new Set(restaurants.map(x => x.cuisine))])}
      <label><input type="checkbox" checked={s.veg} onChange={e => edit({ veg: e.target.checked, cart: {} })} /> Vegetarian only</label>
      {party && <><label><input type="checkbox" checked={s.packedOnly} onChange={e => set({ packedOnly: e.target.checked })} /> Needs packed meals</label><label><input type="checkbox" checked={s.decorOnly} onChange={e => set({ decorOnly: e.target.checked })} /> Needs decorations</label></>}
      <Field label="Requirements"><textarea className="field" value={s.notes} onChange={e => edit({ notes: e.target.value })} /></Field>
      <button className="btn">{party ? 'Find Event Partners' : 'Find My Celebration'}</button>
    </form>}

    {s.step === 1 && loading && <p role="status" className="card animate-pulse">Finding places that match…</p>}
    {s.step === 1 && !loading && <>
      <header className="discovery-heading"><div><span className="eyebrow">PERSONALISED DISCOVERY</span><h1>Find your celebration spot</h1><p>Ranked against your group size, budget, cuisine and distance.</p></div><button className="btn-primary" onClick={() => set({ sort: 'Recommended' })}>✦ Find my perfect celebration</button></header>
      <div className="discovery-controls"><input aria-label="Search restaurants" className="field" placeholder="Search restaurants or cuisine" value={query} onChange={e => setQuery(e.target.value)} />{pickFrom('Sort by', 'sort', ['Recommended', 'Nearest', 'Lowest cost', 'Highest rating'])}</div>
      <div className="recommendation-note"><b>Smart matches</b><span>Prototype recommendation · grounded in the partner menu and capability data</span></div>
      {!matches.length && <p className="card">No matches. Go back to Details and widen the radius, budget or filters.</p>}
      <div className="restaurant-grid">{matches.map((x, index) => <article key={x.id} className="restaurant-card"><img src={x.image} alt={`${x.name} food`} onError={e => { e.currentTarget.src='/images/photos/cafe.jpg' }} /><div className="restaurant-card-body"><div className="restaurant-card-head"><h3>{x.name}</h3><span>★ {x.rating}</span></div><p className="restaurant-meta">{x.cuisine} · {x.km} km · Seats {x.seats}</p><p className="text-sm">{rupees(Math.min(...x.menu.map(i => i.price)))}–{rupees(Math.max(...x.menu.map(i => i.price)))} · {slots.length - 1} demo slots</p><div className="capability-list"><span>{x.events ? 'Events' : 'Dining only'}</span>{x.packed && <span>Packed meals</span>}{x.decor && <span>Decor</span>}</div><p className="restaurant-estimate">Estimated {rupees(estimate(x))}</p>
        <p className="match-reason">{index === 0 ? '✦ Top match' : rankById.get(x.id)?.reasons[0]}</p>
        <button className="btn mt-2" onClick={() => edit({ step: 2, rid: x.id, cart: {}, decor: [], slot: '', request: 'Not sent', why: '', food: 'shared' })}>Select</button></div></article>)}</div></>}

    {s.step === 2 && r && <div className="grid gap-4 md:grid-cols-2">
      <section className="restaurant-detail">
        <img className="detail-cover" src={r.image} alt={`${r.name} restaurant and food`} onError={e => { e.currentTarget.src='/images/photos/cafe.jpg' }}/>
        <div className="detail-content">
          <div className="detail-title"><div><span className="eyebrow">{r.cuisine} · {r.area}</span><h2>{r.name}</h2><p>★ {r.rating} · {r.km} km · Seats up to {r.seats}</p></div><b>{rupees(Math.min(...r.menu.map(i=>i.price)))}–{rupees(Math.max(...r.menu.map(i=>i.price)))}</b></div>
          <div className="detail-tabs">{(['Overview','Menu','Packages','Services'] as const).map(tab=><button key={tab} className={detailTab===tab?'active':''} onClick={()=>setDetailTab(tab)}>{tab}</button>)}</div>
          <p className="detail-tab-copy">{detailTab==='Overview'?`${r.name} is ${r.km} km away in ${r.area}. This partner seats up to ${r.seats} guests.`:detailTab==='Menu'?`${r.menu.length} catalogue dishes with mock prices and serving sizes.`:detailTab==='Packages'?`Group menu built from the partner's available dishes. Event hosting ${r.events?'supported':'not offered'}.`: `Packed meals ${r.packed?'available':'not offered'} · Decoration ${r.decor?'available':'not offered'} · Events ${r.events?'supported':'not offered'}.`}</p>
        </div>
      </section>
      <section className="card"><h2 className="text-xl font-bold">{r.name}: build your menu</h2>
        {party && r.packed && <div className="my-2 flex gap-2">{['shared', 'packed'].map(f => <button key={f} className={s.food === f ? 'btn' : 'btn2'} onClick={() => edit({ food: f })}>{f === 'shared' ? 'Shared food' : 'Packed meals'}</button>)}</div>}
        {packed ? <>{packItems.map(([n, p]) => <label key={n} className="block"><input type="checkbox" checked={s.pack.includes(n)} onChange={() => edit({ pack: s.pack.includes(n) ? s.pack.filter(x => x !== n) : [...s.pack, n] })} /> {n}, {rupees(p)}</label>)}<b>{rupees(unit)} × {s.guests} packs = {rupees(food)}</b></> : <>
          <button className="btn my-2" onClick={() => { const x = recommend(r, s.guests, Math.floor(budget / 1.05), s.veg); edit({ cart: x.cart, why: x.why }) }}>Generate My Celebration Menu</button>
          {s.why && <p className="rounded-lg bg-orange-50 p-2 text-sm"><b>Why we recommended this menu:</b> {s.why} Rule-based suggestion, no AI service is called.</p>}
          <div className="food-item-grid">{r.menu.filter(i => !s.veg || i.veg).map(item => { const quantity=s.cart[item.name]||0; return <article className="food-item-card" key={item.name}><img src={r.image} alt="" onError={e=>{e.currentTarget.src='/images/photos/cafe.jpg'}}/><div><b>{item.name}</b><small>{item.cat} · serves {item.serves} · {rupees(item.price)}</small><div className="food-quantity"><button aria-label={`Remove ${item.name}`} disabled={!quantity} onClick={()=>edit({cart:{...s.cart,[item.name]:quantity-1}})}>−</button><span>{quantity}</span><button aria-label={`Add ${item.name}`} onClick={()=>edit({cart:{...s.cart,[item.name]:quantity+1}})}>+</button></div></div></article>})}</div></>}</section>
      <aside className="card menu-summary"><h2>Group menu summary</h2><p>{s.guests} guests · {s.occasion}</p>{Object.entries(s.cart).filter(([,q])=>q>0).map(([name,q])=><div className="menu-summary-line" key={name}><span>{q} × {name}</span><b>{rupees((r.menu.find(i=>i.name===name)?.price||0)*q)}</b></div>)}<Row k="Food total" v={rupees(food)}/><Row k="Service fee" v={rupees(fee)}/><Row k="Estimated total" v={rupees(sum)}/><Row k="Per person" v={rupees(sum/(s.guests||1))}/><Row k="Budget remaining" v={rupees(budget-sum)}/><button className="btn-primary w-full" onClick={()=>set({step:3})}>Continue to celebration details</button></aside>
    </div>}

    {s.step === 3 && r && <section className="card">
      <h2 className="text-xl font-bold">Decorations & extra requests</h2>
      <p className="text-ink-muted">Confirm optional services before creating the group expense.</p>
      <div className="my-4 grid gap-4 md:grid-cols-2">
        <div className="card"><h3 className="font-bold">Reservation availability</h3><div className="my-3 flex flex-wrap gap-2">{slots.map((t,i)=><button key={t} disabled={i===r.seats%4} className={s.slot===t?'btn':'btn2'} onClick={()=>edit({slot:t})}>{t}</button>)}</div><p>{s.date||'Choose an event date'} · {s.guests} guests</p></div>
        <div className="card"><h3 className="font-bold">Partner services</h3>{r.decor ? decorations.map(d=><label className="service-option" key={d.name}><input type="checkbox" checked={s.decor.includes(d.name)} onChange={()=>edit({decor:s.decor.includes(d.name)?s.decor.filter(x=>x!==d.name):[...s.decor,d.name]})}/><span>{d.icon} {d.name}</span><b>{rupees(d.price)}</b></label>) : <p>This partner does not provide decorations.</p>}
          <textarea aria-label="Custom request" placeholder="Cake, message, seating or surprise" className="field my-2" value={s.custom} onChange={e=>edit({custom:e.target.value})}/><button className="btn2" disabled={!s.decor.length&&!s.custom.trim()} onClick={sendRequest}>Send request in chat</button> <b>{s.request}</b>
        </div>
      </div>
      <div className="mt-4 flex gap-2"><button className="btn" onClick={() => set({ step: 4 })}>Continue to Split Bill</button><button className="btn2" onClick={() => set({ step: 2 })}>Back to menu</button></div>
    </section>}

    {s.step === 4 && r && <section className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-xl font-bold">Plan the group split</h2><p className="text-ink-muted">This estimate is ready for equal, custom, item-wise or percentage splitting.</p></div>
        <b className="text-2xl text-brand">{rupees(sum)}</b>
      </div>
      <div className="my-4 grid gap-3 sm:grid-cols-3">{s.splitNames.map((name, i) => <label className="participant-preview" key={name}><input value={name} onChange={e => set({ splitNames: s.splitNames.map((n,j) => j === i ? e.target.value : n) })}/><span>{i === 0 ? 'Organiser' : 'Participant'}</span></label>)}</div>
      <div className="flex flex-wrap gap-2"><Link className="btn" to="/split" onClick={openSplit}>Open Split Bill</Link><button className="btn2" onClick={() => set({ step: 5 })}>Continue to summary</button></div>
    </section>}

    {s.step === 5 && r && <section className="card"><h2 className="text-xl font-bold">{s.status}</h2>
      <Row k="Occasion" v={s.occasion} /><Row k="Restaurant" v={r.name} /><Row k="When" v={`${s.date || 'No date'} at ${s.slot || s.time}`} /><Row k="Guests" v={s.guests} />
      <Row k="Menu" v={packed ? `${s.guests} packs: ${s.pack.join(', ')}` : Object.entries(s.cart).filter(e => e[1]).map(([n, q]) => `${q} × ${n}`).join(', ') || 'Nothing added'} />
      <Row k="Food total" v={rupees(food)} /><Row k="Decorations" v={`${s.decor.join(', ') || 'None'} (${rupees(deco)})`} /><Row k="Requests" v={`${s.custom || s.notes || 'None'} (${s.request})`} /><Row k="Service charge (demo 5%)" v={rupees(fee)} /><Row k="Estimated total" v={rupees(sum)} /><Row k="Per person" v={rupees(sum / (s.guests || 1))} />
      {sum > budget && <p className="text-red-700">Over budget by {rupees(sum - budget)}.</p>}
      <div className="mt-3 flex flex-wrap gap-2"><button className="btn2" onClick={() => set({ step: 0 })}>Edit Plan</button><button className="btn2" onClick={() => { set({ status: 'Final quote requested' }); send(`Please quote for ${s.guests} guests, estimate ${rupees(sum)}`) }}>Request Final Quote</button>
        <button className="btn" disabled={!food || !s.date || !s.slot} onClick={() => setAsking(true)}>Confirm Booking</button>
        <Link className="btn-secondary" to="/split" onClick={openSplit}>Split this bill</Link></div>
      {(!food || !s.date || !s.slot) && <p className="text-sm">Add food, a date and a table slot to confirm.</p>}</section>}

    {asking && <Modal text="Confirm this simulated booking?" onNo={() => setAsking(false)} onYes={() => { set({ status: 'Booking confirmed (simulated)' }); setAsking(false) }} />}
    {s.step >= 2 && r && <section className="card"><h2 className="font-bold">Chat with {r.name} (mock)</h2>
      <div className="max-h-64 overflow-auto" aria-live="polite">{chat.map((m, i) => <p key={i} className={`my-1 w-fit rounded-xl p-2 ${m.me ? 'ml-auto bg-orange-100' : 'bg-gray-100'}`}><small>{m.me ? 'You' : r.name}, {m.at}</small><br />{m.text}</p>)}</div>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); send(msg) }}><input aria-label="Message" className="field" value={msg} onChange={e => setMsg(e.target.value)} placeholder="Ask about availability or menu" /><button className="btn">Send</button></form></section>}
  </div>
}
