import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarClock,
  Check,
  EyeOff,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react'
import { AI_PRESETS, PARTY_PACKS, type PartyPack } from '../data/mockData'
import { rupees } from '../services/logic'
import PartyFoodMcpOrder from './PartyFoodMcpOrder'

interface PartyOrderViewProps {
  area: string
  onBack: () => void
}

const OCCASIONS = ['All', 'Birthday', 'Exam Over', 'Movie Night', 'Get-Together'] as const
const GUEST_OPTIONS = [
  { label: '4+ guests', value: 4 },
  { label: '6+ guests', value: 6 },
  { label: '8+ guests', value: 8 },
  { label: '12+ guests', value: 12 },
]
const BUDGET_OPTIONS = [
  { label: 'Any budget', value: 0 },
  { label: 'Under ₹1,000', value: 1000 },
  { label: 'Under ₹2,000', value: 2000 },
  { label: 'Under ₹3,500', value: 3500 },
]

function matchPackFromPrompt(prompt: string): number {
  const q = prompt.toLowerCase()
  if (/birthday|cake|midnight|11:30|waffle|red velvet/.test(q)) {
    return /waffle|red velvet|8/.test(q) ? 6 : 2
  }
  if (/movie|popcorn|burger|momo|marathon/.test(q)) {
    return /momo|veg|6/.test(q) ? 4 : 3
  }
  if (/biryani|handi|12|get-together|get together/.test(q)) return 5
  return 1
}

export default function PartyOrderView({ area, onBack }: PartyOrderViewProps) {
  const navigate = useNavigate()

  // Filter bar state
  const [occasion, setOccasion] = useState<string>('All')
  const [minGuests, setMinGuests] = useState<number>(4)
  const [maxBudget, setMaxBudget] = useState<number>(0)
  const [vegOnly, setVegOnly] = useState<boolean>(false)

  // Optional delivery details modal state
  const [editingDetails, setEditingDetails] = useState(false)
  const [deliveryDate, setDeliveryDate] = useState('')
  const [deliveryTime, setDeliveryTime] = useState('21:00')
  const [deliveryLocation, setDeliveryLocation] = useState(area || 'College Road')

  // AI Party Planner state
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [bestMatchId, setBestMatchId] = useState<number | null>(null)
  const [activePresetId, setActivePresetId] = useState<string | null>(null)

  // Slide-over drawer state
  const [selectedPack, setSelectedPack] = useState<PartyPack | null>(null)
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([])
  const [deliverySlot, setDeliverySlot] = useState<string>('')
  const [treatMode, setTreatMode] = useState<boolean>(false)

  useEffect(() => {
    if (!selectedPack) {
      document.body.style.overflow = ''
      document.body.classList.remove('drawer-open')
      return
    }
    document.body.style.overflow = 'hidden'
    document.body.classList.add('drawer-open')
    return () => {
      document.body.style.overflow = ''
      document.body.classList.remove('drawer-open')
    }
  }, [selectedPack])

  const runAiPlanner = (promptText: string, presetTargetId?: number) => {
    setAiLoading(true)
    const targetId = presetTargetId ?? matchPackFromPrompt(promptText)
    setTimeout(() => {
      setBestMatchId(targetId)
      // Reset filters if the matched pack would otherwise be hidden
      const matched = PARTY_PACKS.find(p => p.id === targetId)
      if (matched) {
        if (occasion !== 'All' && matched.occasion !== occasion) setOccasion('All')
        if (matched.serves < minGuests) setMinGuests(4)
        if (maxBudget > 0 && matched.price > maxBudget) setMaxBudget(0)
        if (vegOnly && matched.type !== 'veg') setVegOnly(false)
      }
      setAiLoading(false)
    }, 450)
  }

  const handlePresetClick = (presetId: string) => {
    const preset = AI_PRESETS.find(p => p.id === presetId)
    if (!preset) return
    setActivePresetId(preset.id)
    setAiPrompt(preset.prompt)
    runAiPlanner(preset.prompt, preset.targetPackId)
  }

  const filteredPacks = useMemo(() => {
    const list = PARTY_PACKS.filter(pack => {
      if (occasion !== 'All' && pack.occasion !== occasion) return false
      if (pack.serves < minGuests) return false
      if (maxBudget > 0 && pack.price > maxBudget) return false
      if (vegOnly && pack.type !== 'veg') return false
      return true
    })
    if (bestMatchId !== null) {
      return [...list].sort((a, b) => (a.id === bestMatchId ? -1 : b.id === bestMatchId ? 1 : 0))
    }
    return list
  }, [occasion, minGuests, maxBudget, vegOnly, bestMatchId])

  const openOfferDrawer = (pack: PartyPack) => {
    setSelectedPack(pack)
    setSelectedAddOns([])
    setDeliverySlot(
      deliveryDate ? `${deliveryDate} at ${deliveryTime}` : pack.defaultSlot
    )
  }

  const toggleAddOn = (name: string) => {
    setSelectedAddOns(prev =>
      prev.includes(name) ? prev.filter(item => item !== name) : [...prev, name]
    )
  }

  const addOnTotal = useMemo(() => {
    if (!selectedPack) return 0
    return selectedPack.addOns
      .filter(a => selectedAddOns.includes(a.name))
      .reduce((sum, a) => sum + a.price, 0)
  }, [selectedPack, selectedAddOns])

  const drawerTotal = (selectedPack?.price || 0) + addOnTotal

  const handleSplitAndCheckout = () => {
    if (!selectedPack) return
    const participantCount = Math.min(selectedPack.serves, 4)
    const defaultNames = ['You (Host)', 'Aarav', 'Meera', 'Kabir', 'Riya', 'Dev'].slice(
      0,
      participantCount
    )
    const ids = defaultNames.map((_, i) => `party-p${i + 1}`)
    const perShare = Math.round(drawerTotal / defaultNames.length)

    localStorage.setItem(
      'sc-split-title',
      JSON.stringify(`${selectedPack.title} · ${selectedPack.restaurant}`)
    )
    localStorage.setItem('sc-split-total', JSON.stringify(drawerTotal))
    localStorage.setItem(
      'sc-split-participants',
      JSON.stringify(
        defaultNames.map((name, i) => ({
          id: ids[i],
          name,
          organiser: i === 0,
          status: i === 0 ? 'paid' : 'pending',
          paid: i === 0 ? perShare : 0,
          custom: perShare,
          percentage: +(100 / defaultNames.length).toFixed(1),
        }))
      )
    )

    const lines = [
      {
        id: `pack-${selectedPack.id}`,
        name: selectedPack.title,
        price: selectedPack.price,
        qty: 1,
        assigned: ids,
      },
      ...selectedPack.addOns
        .filter(a => selectedAddOns.includes(a.name))
        .map((a, idx) => ({
          id: `addon-${idx}`,
          name: a.name,
          price: a.price,
          qty: 1,
          assigned: ids,
        })),
    ]
    localStorage.setItem('sc-split-items', JSON.stringify(lines))
    navigate('/split')
  }

  const slotOptions = selectedPack
    ? Array.from(
        new Set([
          selectedPack.defaultSlot,
          'Deliver Tomorrow at 11:30 PM',
          'Tonight, 10:30 PM',
          'Tomorrow, 8:00 PM',
        ])
      )
    : []

  return (
    <div className="space-y-5 animate-in-up">
      {/* Back link + page header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-secondary hover:text-brand transition cursor-pointer"
          >
            <ArrowLeft size={15} />
            Back to Celebrations
          </button>
          <h1 className="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">
            Order for a Party
          </h1>
          <p className="text-sm text-ink-secondary">
            Ready-made group combos &amp; campus party offers near{' '}
            <span className="font-semibold text-ink">{deliveryLocation}</span>
          </p>
        </div>
        {deliveryDate && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-dark">
            <CalendarClock size={13} />
            {deliveryDate} · {deliveryTime}
          </span>
        )}
      </div>

      {/* 1. Top Compact Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-line bg-white px-4 py-3 shadow-card">
        <label className="flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-1.5 text-xs font-semibold text-ink-secondary">
          <span>Occasion</span>
          <select
            aria-label="Occasion"
            value={occasion}
            onChange={e => setOccasion(e.target.value)}
            className="bg-transparent font-bold text-ink outline-none cursor-pointer"
          >
            {OCCASIONS.map(opt => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-1.5 text-xs font-semibold text-ink-secondary">
          <Users size={13} className="text-brand" />
          <select
            aria-label="Guests"
            value={minGuests}
            onChange={e => setMinGuests(Number(e.target.value))}
            className="bg-transparent font-bold text-ink outline-none cursor-pointer"
          >
            {GUEST_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-1.5 text-xs font-semibold text-ink-secondary">
          <span>Budget</span>
          <select
            aria-label="Budget"
            value={maxBudget}
            onChange={e => setMaxBudget(Number(e.target.value))}
            className="bg-transparent font-bold text-ink outline-none cursor-pointer"
          >
            {BUDGET_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => setVegOnly(v => !v)}
          aria-pressed={vegOnly}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            vegOnly
              ? 'border-veg bg-emerald-50 text-veg'
              : 'border-line bg-white text-ink-secondary hover:border-ink-muted'
          }`}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              vegOnly ? 'bg-veg' : 'bg-emerald-500/50'
            }`}
          />
          Veg Only
        </button>

        <button
          type="button"
          onClick={() => setEditingDetails(true)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-bold text-ink-secondary hover:border-brand hover:text-brand transition cursor-pointer"
        >
          <SlidersHorizontal size={13} />
          Edit details
        </button>
      </div>

      {/* 2. Quick AI Party Planner Banner */}
      <section className="rounded-2xl border border-brand-border bg-brand-soft p-4">
        <form
          onSubmit={e => {
            e.preventDefault()
            setActivePresetId(null)
            runAiPlanner(aiPrompt)
          }}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2 text-brand-dark font-extrabold text-sm shrink-0">
            <Sparkles size={17} className="text-brand" />
            <span>AI Party Planner</span>
          </div>
          <input
            type="text"
            aria-label="Describe your party"
            value={aiPrompt}
            onChange={e => {
              setAiPrompt(e.target.value)
              setActivePresetId(null)
            }}
            placeholder="e.g., Exam-over party for 8, ₹2,000, 4 veg / 4 non-veg, need cake + drinks"
            className="flex-1 rounded-xl border border-brand-border bg-white px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
          <button
            type="submit"
            disabled={aiLoading}
            className="btn-primary shrink-0 !min-h-[38px] !py-2 !px-4 !text-xs"
          >
            <Sparkles size={14} />
            {aiLoading ? 'Planning...' : 'Plan My Party'}
          </button>
        </form>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Quick presets:
          </span>
          {AI_PRESETS.map(preset => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handlePresetClick(preset.id)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                activePresetId === preset.id
                  ? 'border-brand bg-brand text-white'
                  : 'border-brand-border bg-white text-ink-secondary hover:border-brand hover:text-brand-dark'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      <PartyFoodMcpOrder
        guestCount={minGuests}
        budget={maxBudget}
        occasion={occasion}
        vegetarian={vegOnly}
      />

      {/* 3. Restaurant Party Offers Grid */}
      {filteredPacks.length === 0 ? (
        <div className="card text-center py-10">
          <p className="text-base font-bold text-ink">
            No party packs match those exact filters.
          </p>
          <p className="mt-1 text-sm text-ink-secondary">
            Try widening your budget, guest count, or turning off Veg Only.
          </p>
          <button
            type="button"
            onClick={() => {
              setOccasion('All')
              setMinGuests(4)
              setMaxBudget(0)
              setVegOnly(false)
            }}
            className="btn-secondary mt-4"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredPacks.map(pack => {
            const isBestMatch = pack.id === bestMatchId
            const perPerson = Math.round(pack.price / pack.serves)
            return (
              <article
                key={pack.id}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-card transition hover:shadow-card-hover ${
                  isBestMatch ? 'border-brand ring-2 ring-brand/20' : 'border-line'
                }`}
              >
                {/* Banner Image + Badges */}
                <div className="relative h-44 w-full overflow-hidden bg-surface-muted">
                  <img
                    src={pack.image}
                    alt={`${pack.restaurant} - ${pack.title}`}
                    onError={e => {
                      e.currentTarget.src = '/images/photos/cafe.jpg'
                    }}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-brand px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
                    {pack.badge}
                  </span>
                  {isBestMatch && (
                    <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
                      <Sparkles size={11} className="text-brand" />
                      Best AI Match
                    </span>
                  )}
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-ink-secondary">
                      {pack.restaurant}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-bold text-veg shrink-0">
                      <Star size={11} className="fill-veg text-veg" />
                      {pack.rating}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <span>{pack.distance}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          pack.type === 'veg'
                            ? 'bg-veg'
                            : pack.type === 'non-veg'
                              ? 'bg-nonveg'
                              : 'bg-amber-500'
                        }`}
                      />
                      {pack.type === 'veg'
                        ? 'Pure Veg'
                        : pack.type === 'non-veg'
                          ? 'Non-Veg'
                          : 'Veg & Non-Veg'}
                    </span>
                  </div>

                  <h3 className="mt-2 text-base font-extrabold text-ink leading-snug">
                    {pack.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                    Serves {pack.serves} · {pack.summary}
                  </p>

                  {/* Secondary Tags */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {pack.tags.map(tag => (
                      <span
                        key={tag}
                        className="rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-semibold text-ink-secondary"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {/* Pricing & CTA */}
                  <div className="mt-auto pt-4">
                    <div className="flex items-baseline justify-between border-t border-line pt-3">
                      <div>
                        <span className="text-lg font-extrabold text-ink tabular-nums">
                          {rupees(pack.price)}
                        </span>
                        <span className="ml-1.5 text-xs text-ink-muted line-through tabular-nums">
                          {rupees(pack.originalPrice)}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-brand-dark tabular-nums">
                        ~{rupees(perPerson)}/person
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openOfferDrawer(pack)}
                      className="btn-primary mt-3 w-full !min-h-[40px]"
                    >
                      View Party Offer
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Optional "Edit details" modal */}
      {editingDetails && (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4"
          onClick={() => setEditingDetails(false)}
          onKeyDown={e => e.key === 'Escape' && setEditingDetails(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit party delivery details"
            className="card w-full max-w-sm animate-modal-in"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-ink">Delivery Details</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setEditingDetails(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <label className="block font-semibold text-ink">
                Delivery Location
                <div className="relative mt-1">
                  <MapPin
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-brand"
                  />
                  <input
                    type="text"
                    value={deliveryLocation}
                    onChange={e => setDeliveryLocation(e.target.value)}
                    className="field !mt-0 !pl-9"
                  />
                </div>
              </label>
              <label className="block font-semibold text-ink">
                Date
                <input
                  type="date"
                  value={deliveryDate}
                  min={new Date().toLocaleDateString('en-CA')}
                  onChange={e => setDeliveryDate(e.target.value)}
                  className="field"
                />
              </label>
              <label className="block font-semibold text-ink">
                Preferred Time
                <input
                  type="time"
                  value={deliveryTime}
                  onChange={e => setDeliveryTime(e.target.value)}
                  className="field"
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDetails(false)}
                className="btn-primary !min-h-[38px]"
              >
                Save Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Slide-over Party Offer Drawer */}
      {selectedPack &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex justify-end"
            onKeyDown={e => e.key === 'Escape' && setSelectedPack(null)}
          >
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setSelectedPack(null)}
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label={selectedPack.title}
              className="relative z-10 w-full max-w-md h-dvh bg-white shadow-2xl flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              {/* Drawer Header */}
              <div className="shrink-0 flex items-start justify-between gap-3 border-b border-line px-5 py-4">
                <div>
                  <span className="inline-block rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-extrabold text-brand-dark">
                    {selectedPack.badge} · Serves {selectedPack.serves}
                  </span>
                  <h2 className="mt-1.5 text-lg font-extrabold text-ink">
                    {selectedPack.title}
                  </h2>
                  <p className="text-xs font-semibold text-ink-secondary">
                    {selectedPack.restaurant} · ★ {selectedPack.rating} · {selectedPack.distance}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  onClick={() => setSelectedPack(null)}
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Drawer Middle Content */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 scrollbar-subtle">
                {/* Itemized Combo Contents */}
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                    What&apos;s inside this combo
                  </h3>
                  <ul className="mt-2.5 space-y-2">
                    {selectedPack.items.map(item => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink"
                      >
                        <Check size={16} className="mt-0.5 shrink-0 text-veg" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Optional Add-ons */}
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                    Optional Add-ons (Cake, Drinks &amp; Decor)
                  </h3>
                  <div className="mt-2.5 space-y-2">
                    {selectedPack.addOns.map(addon => {
                      const checked = selectedAddOns.includes(addon.name)
                      return (
                        <label
                          key={addon.name}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm cursor-pointer transition ${
                            checked
                              ? 'border-brand bg-brand-soft'
                              : 'border-line bg-white hover:border-ink-muted'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 font-semibold text-ink">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAddOn(addon.name)}
                              className="accent-brand h-4 w-4"
                            />
                            {addon.name}
                          </span>
                          <span className="font-bold text-ink tabular-nums">
                            {treatMode ? 'Hidden' : `+${rupees(addon.price)}`}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>

                {/* Delivery Slot Selector */}
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                    Delivery Slot ({deliveryLocation})
                  </h3>
                  <select
                    aria-label="Delivery slot"
                    value={deliverySlot}
                    onChange={e => setDeliverySlot(e.target.value)}
                    className="field text-sm font-semibold"
                  >
                    {slotOptions.map(slot => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Price Summary */}
                <div className="rounded-2xl border border-line bg-canvas p-4 space-y-1.5 text-sm">
                  {treatMode ? (
                    <div className="flex items-center gap-2 text-brand-dark font-bold">
                      <EyeOff size={16} />
                      <span>Treat Mode Active — Prices are hidden from guests</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between text-ink-secondary">
                        <span>Party Combo</span>
                        <span className="font-semibold text-ink tabular-nums">
                          {rupees(selectedPack.price)}
                        </span>
                      </div>
                      {addOnTotal > 0 && (
                        <div className="flex justify-between text-ink-secondary">
                          <span>Add-ons ({selectedAddOns.length})</span>
                          <span className="font-semibold text-ink tabular-nums">
                            {rupees(addOnTotal)}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Drawer Footer Actions */}
              <div className="shrink-0 border-t border-line bg-white px-5 py-4 space-y-2.5">
                {!treatMode && (
                  <div className="flex items-baseline justify-between pb-1">
                    <div>
                      <span className="text-xs font-semibold text-ink-secondary">Total</span>
                      <span className="ml-2 text-lg font-extrabold text-ink tabular-nums">
                        {rupees(drawerTotal)}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-brand-dark tabular-nums">
                      ~{rupees(Math.round(drawerTotal / selectedPack.serves))}/person ({selectedPack.serves} guests)
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setTreatMode(t => !t)}
                  className={`w-full btn-secondary !min-h-[40px] ${
                    treatMode ? '!border-brand !bg-brand-soft !text-brand-dark' : ''
                  }`}
                >
                  <EyeOff size={15} />
                  {treatMode
                    ? 'Treat Mode Enabled (Show Prices)'
                    : 'Enable Treat Mode (Hide Prices)'}
                </button>
                <button
                  type="button"
                  onClick={handleSplitAndCheckout}
                  className="btn-primary w-full"
                >
                  Split Bill &amp; Checkout
                </button>
              </div>
            </aside>
          </div>,
          document.body
        )}
    </div>
  )
}
