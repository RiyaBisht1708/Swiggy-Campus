import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Heart,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react'
import { CAFE_VENUES, type CafeVenue } from '../data/mockData'
import { rupees } from '../services/logic'
import DineoutMcpDiscovery from './DineoutMcpDiscovery'

interface CafeDiscoveryViewProps {
  area: string
  onBack: () => void
}

const CATEGORY_CHIPS = [
  'All',
  'Aesthetic Cafés',
  'Budget-Friendly',
  'Date Night',
  'Birthday Outings',
  'Group Hangouts',
  'Study-Friendly',
  'Rooftop',
] as const

const BUDGET_PILLS = [
  { id: 'all', label: 'Any Budget' },
  { id: 'under250', label: 'Under ₹250' },
  { id: '250to500', label: '₹250–₹500' },
  { id: '500plus', label: '₹500+' },
] as const

const RATING_PILLS = [
  { id: 'all', label: 'Any Rating' },
  { id: '4.5', label: '4.5+' },
  { id: '4.0', label: '4.0+' },
] as const

const CUISINE_PILLS = [
  'All',
  'Café',
  'Continental',
  'Italian',
  'North Indian',
  'Multi-cuisine',
] as const

const TIME_SLOTS = ['1:00 PM', '5:00 PM', '7:30 PM', '9:30 PM'] as const

interface SuggestedComboItem {
  name: string
  price: number
  qty: number
  veg: boolean
}

interface SuggestedCombo {
  items: SuggestedComboItem[]
  cart: Record<string, number>
  total: number
  perPerson: number
  remaining: number
  withinBudget: boolean
}

function buildSuggestedCombo(
  venue: CafeVenue,
  budget: number,
  guests: number,
  vegOnly: boolean
): SuggestedCombo {
  const pool = vegOnly ? venue.menu.filter(m => m.veg) : venue.menu
  const safeGuests = Math.max(1, guests)
  const safeBudget = Math.max(0, budget)

  if (pool.length === 0) {
    return {
      items: [],
      cart: {},
      total: 0,
      perPerson: 0,
      remaining: safeBudget,
      withinBudget: false,
    }
  }

  const cart: Record<string, number> = {}
  let currentTotal = 0

  // First pass: pick up to 1 of each dish (deterministic order) while staying within budget
  for (const dish of pool) {
    if (currentTotal + dish.price <= safeBudget) {
      cart[dish.name] = (cart[dish.name] || 0) + 1
      currentTotal += dish.price
    }
  }

  // Fallback if even the cheapest dish exceeds budget: include the cheapest dish
  if (currentTotal === 0) {
    const cheapest = [...pool].sort((a, b) => a.price - b.price)[0]
    cart[cheapest.name] = 1
    currentTotal = cheapest.price
  } else {
    // Second pass: scale quantities up toward guest count while staying within budget
    const sortedForScale = [...pool].sort((a, b) => a.price - b.price)
    let totalQty = Object.values(cart).reduce((a, b) => a + b, 0)
    let added = true
    while (added && totalQty < safeGuests) {
      added = false
      for (const dish of sortedForScale) {
        if (currentTotal + dish.price <= safeBudget) {
          cart[dish.name] = (cart[dish.name] || 0) + 1
          currentTotal += dish.price
          totalQty += 1
          added = true
          if (totalQty >= safeGuests) break
        }
      }
    }
  }

  const items: SuggestedComboItem[] = pool
    .filter(d => (cart[d.name] || 0) > 0)
    .map(d => ({
      name: d.name,
      price: d.price,
      qty: cart[d.name],
      veg: d.veg,
    }))

  const remaining = safeBudget - currentTotal
  return {
    items,
    cart,
    total: currentTotal,
    perPerson: Math.round(currentTotal / safeGuests),
    remaining,
    withinBudget: currentTotal <= safeBudget && currentTotal > 0,
  }
}

export default function CafeDiscoveryView({ area, onBack }: CafeDiscoveryViewProps) {
  const navigate = useNavigate()

  // Search, sort & filters
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<'rating' | 'nearest' | 'budget'>('rating')
  const [category, setCategory] = useState<string>('All')
  const [showFilters, setShowFilters] = useState(true)
  const [budgetFilter, setBudgetFilter] = useState<string>('all')
  const [ratingFilter, setRatingFilter] = useState<string>('all')
  const [cuisineFilter, setCuisineFilter] = useState<string>('All')
  const [savedIds, setSavedIds] = useState<string[]>([])

  // Group Menu Planner state
  const [groupBudget, setGroupBudget] = useState<number>(1500)
  const [groupGuests, setGroupGuests] = useState<number>(5)
  const [vegOnlyPlanner, setVegOnlyPlanner] = useState<boolean>(false)
  const [compareOpen, setCompareOpen] = useState<boolean>(false)

  // Drawer state
  const [selectedVenue, setSelectedVenue] = useState<CafeVenue | null>(null)
  const [drawerTab, setDrawerTab] = useState<'Overview' | 'Menu' | 'Reserve a Table'>('Overview')
  const [menuCart, setMenuCart] = useState<Record<string, number>>({})

  // Reservation state
  const [resDate, setResDate] = useState(() => new Date().toLocaleDateString('en-CA'))
  const [resSlot, setResSlot] = useState<string>('7:30 PM')
  const [resGuests, setResGuests] = useState<number>(4)
  const [resSeating, setResSeating] = useState<string>('Indoor')
  const [resNote, setResNote] = useState<string>('')
  const [resConfirmed, setResConfirmed] = useState<boolean>(false)

  useEffect(() => {
    const anyModalOpen = Boolean(selectedVenue) || compareOpen
    if (!anyModalOpen) {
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
  }, [selectedVenue, compareOpen])

  const toggleSave = (id: string) => {
    setSavedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  const clearAllFilters = () => {
    setSearch('')
    setCategory('All')
    setBudgetFilter('all')
    setRatingFilter('all')
    setCuisineFilter('All')
  }

  const hasActiveFilters =
    search.trim() !== '' ||
    category !== 'All' ||
    budgetFilter !== 'all' ||
    ratingFilter !== 'all' ||
    cuisineFilter !== 'All'

  const filteredVenues = useMemo(() => {
    const q = search.trim().toLowerCase()
    return CAFE_VENUES.filter(v => {
      if (q) {
        const hay = `${v.name} ${v.cuisine} ${v.description} ${v.vibeBadge} ${v.categories.join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (category !== 'All' && !v.categories.includes(category)) return false
      if (budgetFilter === 'under250' && v.costPerPerson >= 250) return false
      if (budgetFilter === '250to500' && (v.costPerPerson < 250 || v.costPerPerson > 500)) return false
      if (budgetFilter === '500plus' && v.costPerPerson <= 500) return false
      if (ratingFilter === '4.5' && v.rating < 4.5) return false
      if (ratingFilter === '4.0' && v.rating < 4.0) return false
      if (cuisineFilter !== 'All' && !v.cuisineTags.includes(cuisineFilter)) return false
      return true
    }).sort((a, b) => {
      if (sortBy === 'nearest') return a.distanceKm - b.distanceKm
      if (sortBy === 'budget') return a.costPerPerson - b.costPerPerson
      return b.rating - a.rating
    })
  }, [search, category, budgetFilter, ratingFilter, cuisineFilter, sortBy])

  const openVenueDrawer = (
    venue: CafeVenue,
    initialTab: 'Overview' | 'Menu' | 'Reserve a Table' = 'Overview',
    initialCart: Record<string, number> = {},
    initialGuests?: number
  ) => {
    setSelectedVenue(venue)
    setDrawerTab(initialTab)
    setMenuCart(initialCart)
    setResSeating(venue.seatingOptions[0] || 'Indoor')
    setResGuests(Math.min(initialGuests ?? 4, venue.maxSeats))
    setResNote('')
    setResConfirmed(false)
  }

  const combosByVenueId = useMemo(() => {
    const map = new Map<string, SuggestedCombo>()
    for (const v of CAFE_VENUES) {
      map.set(v.id, buildSuggestedCombo(v, groupBudget, groupGuests, vegOnlyPlanner))
    }
    return map
  }, [groupBudget, groupGuests, vegOnlyPlanner])

  const topCompareVenues = useMemo(() => {
    const source = filteredVenues.length > 0 ? filteredVenues : CAFE_VENUES
    return [...source]
      .sort((a, b) => {
        const ca = combosByVenueId.get(a.id)
        const cb = combosByVenueId.get(b.id)
        const aOk = ca?.withinBudget ? 1 : 0
        const bOk = cb?.withinBudget ? 1 : 0
        if (aOk !== bOk) return bOk - aOk
        return b.rating - a.rating
      })
      .slice(0, 3)
  }, [filteredVenues, combosByVenueId])

  const updateCart = (dishName: string, delta: number) => {
    setMenuCart(prev => {
      const nextQty = Math.max(0, (prev[dishName] || 0) + delta)
      return { ...prev, [dishName]: nextQty }
    })
  }

  const menuTotal = useMemo(() => {
    if (!selectedVenue) return 0
    return selectedVenue.menu.reduce(
      (sum, item) => sum + item.price * (menuCart[item.name] || 0),
      0
    )
  }, [selectedVenue, menuCart])

  const estimatedTotal = useMemo(() => {
    if (!selectedVenue) return 0
    return menuTotal > 0 ? menuTotal : selectedVenue.costPerPerson * resGuests
  }, [selectedVenue, menuTotal, resGuests])

  const handleSplitBill = () => {
    if (!selectedVenue) return
    const participantCount = Math.min(Math.max(resGuests, 2), 4)
    const defaultNames = ['You', 'Aarav', 'Meera', 'Kabir'].slice(0, participantCount)
    const ids = defaultNames.map((_, i) => `cafe-p${i + 1}`)
    const perShare = Math.round(estimatedTotal / defaultNames.length)

    localStorage.setItem(
      'sc-split-title',
      JSON.stringify(`${selectedVenue.name} · Group Outing`)
    )
    localStorage.setItem('sc-split-total', JSON.stringify(estimatedTotal))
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

    const addedItems = selectedVenue.menu
      .filter(item => (menuCart[item.name] || 0) > 0)
      .map((item, idx) => ({
        id: `cafe-item-${idx}`,
        name: item.name,
        price: item.price,
        qty: menuCart[item.name],
        assigned: ids,
      }))

    localStorage.setItem(
      'sc-split-items',
      JSON.stringify(
        addedItems.length > 0
          ? addedItems
          : [
              {
                id: 'cafe-est-1',
                name: `${selectedVenue.name} Group Estimate (${resGuests} guests)`,
                price: selectedVenue.costPerPerson,
                qty: resGuests,
                assigned: ids,
              },
            ]
      )
    )
    setSelectedVenue(null)
    navigate('/split')
  }

  return (
    <div className="pt-8 space-y-5 animate-in-up">
      {/* 1. Discovery-First Top Section */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-secondary hover:text-brand transition cursor-pointer"
        >
          <ArrowLeft size={15} />
          Back to Celebrations
        </button>
        <h1 className="mt-2 text-2xl font-extrabold text-ink sm:text-3xl">
          Find your next favourite place.
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          From aesthetic cafés to birthday dinners, discover places for every kind of outing near{' '}
          <span className="font-semibold text-ink">{area}</span>.
        </p>
      </div>

      <DineoutMcpDiscovery />

      <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
        Demo café catalogue below · existing prices, menus, filters, and reservation interactions remain prototype data.
      </p>

      {/* Search Bar + Sort By */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="text"
            aria-label="Search cafés, cuisines, or vibes"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search cafés, cuisines, or vibes..."
            className="w-full rounded-2xl border border-line bg-white py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted shadow-card outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label className="flex items-center gap-2 rounded-2xl border border-line bg-white px-3.5 py-2.5 text-xs font-semibold text-ink-secondary shadow-card">
            <span>Sort by</span>
            <select
              aria-label="Sort by"
              value={sortBy}
              onChange={e => setSortBy(e.target.value as 'rating' | 'nearest' | 'budget')}
              className="bg-transparent font-extrabold text-ink outline-none cursor-pointer"
            >
              <option value="rating">Top Rated</option>
              <option value="nearest">Nearest</option>
              <option value="budget">Budget: Low to High</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => setShowFilters(f => !f)}
            className={`inline-flex items-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-extrabold shadow-card transition cursor-pointer ${
              showFilters
                ? 'border-brand bg-brand-soft text-brand-dark'
                : 'border-line bg-white text-ink-secondary hover:text-ink'
            }`}
          >
            <SlidersHorizontal size={14} />
            Filters
          </button>
        </div>
      </div>

      {/* Category Chips */}
      <div className="flex flex-wrap gap-2">
        {CATEGORY_CHIPS.map(chip => {
          const active = category === chip
          return (
            <button
              key={chip}
              type="button"
              onClick={() => setCategory(chip)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'border-brand bg-brand text-white shadow-sm'
                  : 'border-line bg-white text-ink-secondary hover:border-ink-muted hover:text-ink'
              }`}
            >
              {chip}
            </button>
          )
        })}
      </div>

      {/* Compact Group Menu Planner Budget Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-border bg-brand-soft/60 px-4 py-3 shadow-card">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-dark">
            <Sparkles size={14} className="text-brand" />
            Group Menu Planner
          </span>

          <label className="flex items-center gap-1.5 rounded-xl border border-brand-border bg-white px-3 py-1.5 text-xs font-semibold text-ink-secondary">
            <span>Total Group Budget (₹)</span>
            <input
              type="number"
              min={100}
              step={50}
              aria-label="Total Group Budget (₹)"
              value={groupBudget}
              onChange={e => setGroupBudget(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 bg-transparent text-right font-extrabold text-ink tabular-nums outline-none"
            />
          </label>

          <label className="flex items-center gap-1.5 rounded-xl border border-brand-border bg-white px-3 py-1.5 text-xs font-semibold text-ink-secondary">
            <Users size={13} className="text-brand" />
            <span>Guests</span>
            <input
              type="number"
              min={1}
              max={30}
              aria-label="Guests"
              value={groupGuests}
              onChange={e => setGroupGuests(Math.max(0, Number(e.target.value) || 0))}
              className="w-12 bg-transparent text-right font-extrabold text-ink tabular-nums outline-none"
            />
          </label>

          <button
            type="button"
            aria-pressed={vegOnlyPlanner}
            onClick={() => setVegOnlyPlanner(v => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              vegOnlyPlanner
                ? 'border-veg bg-emerald-50 text-veg'
                : 'border-brand-border bg-white text-ink-secondary hover:border-ink-muted'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                vegOnlyPlanner ? 'bg-veg' : 'bg-emerald-500/50'
              }`}
            />
            Veg Only
          </button>
        </div>

        <button
          type="button"
          disabled={groupBudget <= 0 || groupGuests <= 0}
          onClick={() => setCompareOpen(true)}
          className="btn-primary !min-h-[38px] !px-4 !text-xs shrink-0"
        >
          Compare Menus
        </button>
      </div>

      {/* Collapsible Filter Pills */}
      {showFilters && (
        <div className="rounded-2xl border border-line bg-white p-4 shadow-card space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted mr-1">
              Budget:
            </span>
            {BUDGET_PILLS.map(pill => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setBudgetFilter(pill.id)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  budgetFilter === pill.id
                    ? 'border-brand bg-brand-soft text-brand-dark'
                    : 'border-line bg-canvas text-ink-secondary hover:border-ink-muted'
                }`}
              >
                {pill.label}
              </button>
            ))}

            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted ml-2 mr-1">
              Rating:
            </span>
            {RATING_PILLS.map(pill => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setRatingFilter(pill.id)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  ratingFilter === pill.id
                    ? 'border-brand bg-brand-soft text-brand-dark'
                    : 'border-line bg-canvas text-ink-secondary hover:border-ink-muted'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted mr-1">
                Cuisine:
              </span>
              {CUISINE_PILLS.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCuisineFilter(c)}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    cuisineFilter === c
                      ? 'border-brand bg-brand-soft text-brand-dark'
                      : 'border-line bg-canvas text-ink-secondary hover:border-ink-muted'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="font-bold text-ink-secondary">
                {filteredVenues.length} {filteredVenues.length === 1 ? 'place' : 'places'} found
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="font-extrabold text-brand hover:text-brand-dark cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Café & Restaurant Discovery Grid */}
      {filteredVenues.length === 0 ? (
        <div className="card py-10 text-center">
          <p className="text-base font-bold text-ink">
            No cafés or restaurants match those filters.
          </p>
          <p className="mt-1 text-sm text-ink-secondary">
            Try clearing a filter or broadening your budget range.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="btn-secondary mt-4"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredVenues.map(venue => {
            const isSaved = savedIds.includes(venue.id)
            return (
              <article
                key={venue.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition hover:shadow-card-hover"
              >
                {/* Image + Top Badges */}
                <div className="relative h-44 w-full overflow-hidden bg-surface-muted">
                  <img
                    src={venue.image}
                    alt={venue.name}
                    onError={e => {
                      e.currentTarget.src = '/images/photos/cafe.jpg'
                    }}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-brand px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
                    {venue.vibeBadge}
                  </span>
                  <button
                    type="button"
                    aria-label={isSaved ? `Remove ${venue.name} from saved` : `Save ${venue.name}`}
                    onClick={() => toggleSave(venue.id)}
                    className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/95 text-ink shadow transition hover:scale-105 cursor-pointer"
                  >
                    <Heart
                      size={15}
                      className={isSaved ? 'fill-red-500 text-red-500' : 'text-ink-secondary'}
                    />
                  </button>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-extrabold text-ink leading-snug">
                      {venue.name}
                    </h3>
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-bold text-veg shrink-0">
                      <Star size={11} className="fill-veg text-veg" />
                      {venue.rating} ({venue.reviews})
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary font-semibold">
                    <span>{venue.cuisine}</span>
                    <span>·</span>
                    <span className="text-ink font-bold tabular-nums">
                      {rupees(venue.costPerPerson)}/person
                    </span>
                    <span>·</span>
                    <span className="text-ink-muted">{venue.distanceKm} km</span>
                  </div>

                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-bold text-ink-secondary">
                      <Users size={11} className="text-brand" />
                      Seats up to {venue.maxSeats}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs text-ink-secondary">
                    {venue.description}
                  </p>

                  {(() => {
                    const combo = combosByVenueId.get(venue.id)
                    if (!combo || combo.items.length === 0) return null
                    return (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-line bg-canvas px-2.5 py-2 text-[11px]">
                        <span className="font-bold text-ink tabular-nums">
                          Suggested combo: {rupees(combo.total)}{' '}
                          <span className="font-medium text-ink-secondary">
                            ({rupees(combo.perPerson)}/person ·{' '}
                            {combo.remaining >= 0
                              ? `${rupees(combo.remaining)} left`
                              : `${rupees(Math.abs(combo.remaining))} over`}
                            )
                          </span>
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold shrink-0 ${
                            combo.withinBudget
                              ? 'bg-emerald-50 text-veg'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {combo.withinBudget ? 'Within budget' : 'Over budget'}
                        </span>
                      </div>
                    )
                  })()}

                  <button
                    type="button"
                    onClick={() => openVenueDrawer(venue)}
                    className="btn-primary mt-auto w-full !min-h-[40px] !mt-3"
                  >
                    View Details
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Compare Menus Modal */}
      {compareOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onKeyDown={e => e.key === 'Escape' && setCompareOpen(false)}
          >
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-sm"
              onClick={() => setCompareOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Compare Group Menus"
              className="relative z-10 w-full max-w-4xl max-h-[88vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-3 border-b border-line px-6 py-4">
                <div>
                  <h2 className="text-lg font-extrabold text-ink">
                    Compare Group Menus
                  </h2>
                  <p className="text-xs font-semibold text-ink-secondary">
                    Top 3 cafés for {groupGuests}{' '}
                    {groupGuests === 1 ? 'guest' : 'guests'} · Budget{' '}
                    {rupees(groupBudget)}
                    {vegOnlyPlanner ? ' · Veg Only' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close compare modal"
                  onClick={() => setCompareOpen(false)}
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 scrollbar-subtle">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {topCompareVenues.map(venue => {
                    const combo = combosByVenueId.get(venue.id)
                    if (!combo) return null
                    return (
                      <article
                        key={venue.id}
                        className="flex flex-col rounded-2xl border border-line bg-canvas p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-extrabold text-ink">
                              {venue.name}
                            </h3>
                            <p className="text-xs font-semibold text-ink-secondary">
                              {venue.distanceKm} km · {venue.cuisine}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-bold text-veg shrink-0">
                            <Star size={11} className="fill-veg text-veg" />
                            {venue.rating}
                          </span>
                        </div>

                        <div className="mt-3 flex-1 space-y-1.5 rounded-xl border border-line bg-white p-3">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                            Itemised Combo
                          </p>
                          {combo.items.map(item => (
                            <div
                              key={item.name}
                              className="flex items-start justify-between gap-2 text-xs"
                            >
                              <span className="text-ink font-medium">
                                {item.qty} × {item.name}
                              </span>
                              <span className="font-bold text-ink tabular-nums shrink-0">
                                {rupees(item.price * item.qty)}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-3 space-y-1 text-xs">
                          <div className="flex justify-between font-extrabold text-ink">
                            <span>Total</span>
                            <span className="tabular-nums">{rupees(combo.total)}</span>
                          </div>
                          <div className="flex justify-between text-ink-secondary font-semibold">
                            <span>Per Person</span>
                            <span className="tabular-nums">
                              {rupees(combo.perPerson)}
                            </span>
                          </div>
                          <div className="flex justify-between font-bold">
                            <span className="text-ink-secondary">Remaining Budget</span>
                            <span
                              className={`tabular-nums ${
                                combo.remaining >= 0 ? 'text-veg' : 'text-amber-800'
                              }`}
                            >
                              {combo.remaining >= 0
                                ? rupees(combo.remaining)
                                : `−${rupees(Math.abs(combo.remaining))}`}
                            </span>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCompareOpen(false)
                              openVenueDrawer(venue, 'Menu', combo.cart, groupGuests)
                            }}
                            className="btn-secondary w-full !min-h-[38px] !text-xs"
                          >
                            Customise
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCompareOpen(false)
                              openVenueDrawer(
                                venue,
                                'Reserve a Table',
                                combo.cart,
                                groupGuests
                              )
                            }}
                            className="btn-primary w-full !min-h-[38px] !text-xs"
                          >
                            Reserve with Menu
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 3. Venue Detail Centered Modal Popup */}
      {selectedVenue &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onKeyDown={e => e.key === 'Escape' && setSelectedVenue(null)}
          >
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-sm"
              onClick={() => setSelectedVenue(null)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={selectedVenue.name}
              className="relative z-10 w-full max-w-2xl max-h-[88vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              {/* Pinned Header */}
              <div className="shrink-0 border-b border-line px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-extrabold text-brand-dark">
                        {selectedVenue.vibeBadge}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-veg">
                        <Star size={11} className="fill-veg text-veg" />
                        {selectedVenue.rating} ({selectedVenue.reviews})
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-lg font-extrabold text-ink">
                      {selectedVenue.name}
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs font-semibold text-ink-secondary">
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} className="text-brand" />
                        {selectedVenue.distanceKm} km
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} className="text-brand" />
                        {selectedVenue.hours}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close venue drawer"
                    onClick={() => setSelectedVenue(null)}
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* 3 Drawer Tabs */}
                <div className="mt-3 flex gap-1.5 rounded-xl border border-line bg-canvas p-1">
                  {(['Overview', 'Menu', 'Reserve a Table'] as const).map(tab => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setDrawerTab(tab)}
                      className={`flex-1 rounded-lg py-1.5 text-xs font-extrabold transition cursor-pointer ${
                        drawerTab === tab
                          ? 'bg-brand text-white shadow-sm'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Middle Content */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 scrollbar-subtle">
                {drawerTab === 'Overview' && (
                  <>
                    <div className="h-56 w-full overflow-hidden rounded-2xl bg-surface-muted">
                      <img
                        src={selectedVenue.image}
                        alt={selectedVenue.name}
                        onError={e => {
                          e.currentTarget.src = '/images/photos/cafe.jpg'
                        }}
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <p className="text-sm text-ink-secondary leading-relaxed">
                      {selectedVenue.description}
                    </p>

                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                        Vibe &amp; Categories
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {selectedVenue.categories.map(cat => (
                          <span
                            key={cat}
                            className="rounded-full border border-brand-border bg-brand-soft px-3 py-1 text-xs font-bold text-brand-dark"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                        Seating &amp; Capacity
                      </h3>
                      <p className="mt-1.5 text-sm font-semibold text-ink">
                        Up to {selectedVenue.maxSeats} guests ·{' '}
                        {selectedVenue.seatingOptions.join(', ')} seating
                      </p>
                    </div>

                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                        Celebration Services Supported
                      </h3>
                      <ul className="mt-2 space-y-2">
                        {selectedVenue.services.map(srv => (
                          <li
                            key={srv}
                            className="flex items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-sm font-semibold text-ink"
                          >
                            <Check size={15} className="text-veg shrink-0" />
                            {srv}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}

                {drawerTab === 'Menu' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                        Popular Dishes
                      </h3>
                      <span className="text-xs font-bold text-brand-dark">
                        Approx. {rupees(selectedVenue.costPerPerson)}/person
                      </span>
                    </div>

                    <div className="divide-y divide-line rounded-2xl border border-line bg-white">
                      {selectedVenue.menu.map(dish => {
                        const qty = menuCart[dish.name] || 0
                        return (
                          <div
                            key={dish.name}
                            className="flex items-center justify-between gap-3 px-4 py-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                                    dish.veg ? 'bg-veg' : 'bg-nonveg'
                                  }`}
                                  title={dish.veg ? 'Veg' : 'Non-Veg'}
                                />
                                <span className="text-sm font-bold text-ink">
                                  {dish.name}
                                </span>
                              </div>
                              <p className="mt-0.5 pl-4.5 text-xs font-extrabold text-ink-secondary tabular-nums">
                                {rupees(dish.price)}
                              </p>
                            </div>

                            {qty === 0 ? (
                              <button
                                type="button"
                                onClick={() => updateCart(dish.name, 1)}
                                className="rounded-lg border border-brand-border bg-brand-soft px-3 py-1.5 text-xs font-extrabold text-brand-dark hover:bg-brand hover:text-white transition cursor-pointer shrink-0"
                              >
                                + Add
                              </button>
                            ) : (
                              <div className="flex items-center gap-2 rounded-lg border border-brand bg-brand-soft px-2 py-1 shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Remove ${dish.name}`}
                                  onClick={() => updateCart(dish.name, -1)}
                                  className="px-1 text-sm font-extrabold text-brand-dark cursor-pointer"
                                >
                                  −
                                </button>
                                <span className="min-w-[16px] text-center text-xs font-extrabold text-ink tabular-nums">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Add ${dish.name}`}
                                  onClick={() => updateCart(dish.name, 1)}
                                  className="px-1 text-sm font-extrabold text-brand-dark cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {drawerTab === 'Reserve a Table' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                        Date
                        <div className="relative mt-1.5">
                          <CalendarDays
                            size={15}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-brand"
                          />
                          <input
                            type="date"
                            value={resDate}
                            min={new Date().toLocaleDateString('en-CA')}
                            onChange={e => {
                              setResDate(e.target.value)
                              setResConfirmed(false)
                            }}
                            className="field !mt-0 !pl-9 text-sm font-semibold"
                          />
                        </div>
                      </label>

                      <div>
                        <span className="block text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                          Time Slot
                        </span>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {TIME_SLOTS.map(slot => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => {
                                setResSlot(slot)
                                setResConfirmed(false)
                              }}
                              className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                                resSlot === slot
                                  ? 'border-brand bg-brand text-white'
                                  : 'border-line bg-canvas text-ink-secondary hover:border-ink-muted'
                              }`}
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-line bg-canvas px-4 py-3">
                        <div>
                          <span className="text-sm font-extrabold text-ink">
                            Guest Count
                          </span>
                          <p className="text-xs text-ink-muted">
                            Max {selectedVenue.maxSeats} guests
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            aria-label="Decrease guests"
                            disabled={resGuests <= 1}
                            onClick={() => {
                              setResGuests(g => Math.max(1, g - 1))
                              setResConfirmed(false)
                            }}
                            className="h-8 w-8 rounded-lg border border-line bg-white font-extrabold text-ink disabled:opacity-40 cursor-pointer"
                          >
                            −
                          </button>
                          <span className="min-w-[24px] text-center text-sm font-extrabold text-ink tabular-nums">
                            {resGuests}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase guests"
                            disabled={resGuests >= selectedVenue.maxSeats}
                            onClick={() => {
                              setResGuests(g => Math.min(selectedVenue.maxSeats, g + 1))
                              setResConfirmed(false)
                            }}
                            className="h-8 w-8 rounded-lg border border-line bg-white font-extrabold text-ink disabled:opacity-40 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl border border-line bg-canvas px-4 py-3">
                        <span className="block text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                          Seating Preference
                        </span>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {selectedVenue.seatingOptions.map(opt => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                setResSeating(opt)
                                setResConfirmed(false)
                              }}
                              className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                                resSeating === opt
                                  ? 'border-brand bg-brand-soft text-brand-dark'
                                  : 'border-line bg-white text-ink-secondary hover:border-ink-muted'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <label className="block text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                      Special Request (Optional)
                      <textarea
                        rows={2}
                        value={resNote}
                        onChange={e => {
                          setResNote(e.target.value)
                          setResConfirmed(false)
                        }}
                        placeholder="e.g., Birthday cake arrangement, window table, quiet corner..."
                        className="field text-sm font-normal"
                      />
                    </label>

                    {resConfirmed && (
                      <div
                        role="status"
                        className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-1 text-xs text-veg"
                      >
                        <div className="flex items-center gap-2 font-extrabold text-sm">
                          <CheckCircle2 size={17} />
                          <span>Request Submitted (Demo)</span>
                        </div>
                        <p className="font-semibold">
                          {selectedVenue.name} · {resDate} at {resSlot} · {resGuests} guests ({resSeating})
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Pinned Footer Actions */}
              <div className="shrink-0 border-t border-line bg-white px-5 py-4 space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold text-ink-secondary">
                    {menuTotal > 0
                      ? 'Selected Menu Total'
                      : `Estimated (${resGuests} guests)`}
                  </span>
                  <span className="text-lg font-extrabold text-ink tabular-nums">
                    {rupees(estimatedTotal)}
                  </span>
                </div>

                {resConfirmed && drawerTab !== 'Reserve a Table' && (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-veg"
                  >
                    <Sparkles size={14} />
                    <span>Request Submitted (Demo) · {resDate} at {resSlot}</span>
                  </div>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setResConfirmed(true)
                      setDrawerTab('Reserve a Table')
                    }}
                    className="btn-primary flex-1 !min-h-[42px] !text-xs"
                  >
                    Confirm Demo Reservation
                  </button>
                  <button
                    type="button"
                    onClick={handleSplitBill}
                    className="btn-secondary shrink-0 !min-h-[42px] !text-xs"
                  >
                    Split Bill
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
