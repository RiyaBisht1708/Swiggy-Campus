import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  PauseCircle,
  SkipForward,
  Sparkles,
  Star,
  Utensils,
} from 'lucide-react'
import { rupees } from '../services/logic'
import FoodMcpDiscovery from '../components/FoodMcpDiscovery'

type DurationMode = 'weekly' | 'monthly' | 'custom'
type MealSlotId = 'breakfast' | 'lunch' | 'dinner'
type DayKey = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'

interface DishOption {
  name: string
  price: number
}

interface DayDish {
  primary: DishOption
  alternate: DishOption
}

interface PartnerKitchen {
  id: string
  name: string
  rating: number
  avgPrice: number
  baseJoined: number
  menuByDay: Record<DayKey, DayDish>
}

interface MealSlot {
  id: MealSlotId
  label: string
  tabLabel: string
  time: string
  gate: string
  kitchens: PartnerKitchen[]
}

const WEEKDAYS: { key: DayKey; short: string }[] = [
  { key: 'Mon', short: 'M' },
  { key: 'Tue', short: 'T' },
  { key: 'Wed', short: 'W' },
  { key: 'Thu', short: 'T' },
  { key: 'Fri', short: 'F' },
  { key: 'Sat', short: 'S' },
  { key: 'Sun', short: 'S' },
]

const MEAL_SLOTS: MealSlot[] = [
  {
    id: 'breakfast',
    label: 'Breakfast',
    tabLabel: '☕ Breakfast (8:00 AM)',
    time: '8:00–8:15 AM',
    gate: 'Hostel Gate A',
    kitchens: [
      {
        id: 'campus-tiffin',
        name: 'Campus Tiffin House',
        rating: 4.5,
        avgPrice: 79,
        baseJoined: 4,
        menuByDay: {
          Mon: { primary: { name: 'Poha + Masala Chai', price: 69 }, alternate: { name: 'Upma + Ginger Tea', price: 75 } },
          Tue: { primary: { name: 'Aloo Paratha + Curd', price: 79 }, alternate: { name: 'Paneer Paratha + Pickle', price: 89 } },
          Wed: { primary: { name: 'Veg Sandwich + Cold Coffee', price: 85 }, alternate: { name: 'Cheese Toast + Hot Chocolate', price: 95 } },
          Thu: { primary: { name: 'Besan Chilla + Mint Chutney', price: 75 }, alternate: { name: 'Moong Dal Chilla', price: 80 } },
          Fri: { primary: { name: 'Bread Omelette / Paneer Toast', price: 79 }, alternate: { name: 'Scrambled Paneer Bowl', price: 89 } },
          Sat: { primary: { name: 'Chole Kulche (2 pcs)', price: 89 }, alternate: { name: 'Aloo Puri + Halwa', price: 85 } },
          Sun: { primary: { name: 'Stuffed Gobi Paratha + Chai', price: 79 }, alternate: { name: 'Sabudana Khichdi + Curd', price: 75 } },
        },
      },
      {
        id: 'annapurna-south',
        name: 'Annapurna South Indian',
        rating: 4.4,
        avgPrice: 89,
        baseJoined: 2,
        menuByDay: {
          Mon: { primary: { name: 'Idli Sambar (3 pcs) + Chutney', price: 75 }, alternate: { name: 'Medu Vada + Filter Coffee', price: 85 } },
          Tue: { primary: { name: 'Masala Dosa + Coconut Chutney', price: 89 }, alternate: { name: 'Onion Uttapam', price: 95 } },
          Wed: { primary: { name: 'Rava Upma + Filter Coffee', price: 79 }, alternate: { name: 'Pongal + Vada', price: 95 } },
          Thu: { primary: { name: 'Mysore Sada Dosa', price: 85 }, alternate: { name: 'Set Dosa (3 pcs)', price: 89 } },
          Fri: { primary: { name: 'Ghee Roast Dosa + Sambar', price: 99 }, alternate: { name: 'Podi Idli + Chai', price: 85 } },
          Sat: { primary: { name: 'Onion Rava Dosa', price: 95 }, alternate: { name: 'Paneer Dosa', price: 109 } },
          Sun: { primary: { name: 'Mini Tiffin Combo (Idli + Vada + Dosa)', price: 105 }, alternate: { name: 'Curd Rice + Fryums', price: 85 } },
        },
      },
    ],
  },
  {
    id: 'lunch',
    label: 'Lunch',
    tabLabel: '☀️ Lunch (1:00 PM)',
    time: '1:00–1:15 PM',
    gate: 'Main Block Gate',
    kitchens: [
      {
        id: 'homestyle-rasoi',
        name: 'Homestyle Rasoi',
        rating: 4.6,
        avgPrice: 129,
        baseJoined: 5,
        menuByDay: {
          Mon: { primary: { name: 'Homestyle Veg Thali', price: 129 }, alternate: { name: 'Dal Tadka + 4 Roti + Rice', price: 119 } },
          Tue: { primary: { name: 'Rajma Chawal Bowl + Raita', price: 119 }, alternate: { name: 'Chole Chawal Bowl', price: 115 } },
          Wed: { primary: { name: 'Kadai Paneer + 3 Butter Roti', price: 139 }, alternate: { name: 'Matar Paneer + Jeera Rice', price: 135 } },
          Thu: { primary: { name: 'Kadhi Pakora + Jeera Rice', price: 115 }, alternate: { name: 'Aloo Gobhi + 4 Phulka', price: 119 } },
          Fri: { primary: { name: 'Dal Makhani + Laccha Paratha', price: 135 }, alternate: { name: 'Veg Pulao + Boondi Raita', price: 125 } },
          Sat: { primary: { name: 'Special Weekend Veg Thali', price: 145 }, alternate: { name: 'Shahi Paneer + Naan', price: 149 } },
          Sun: { primary: { name: 'Veg Biryani + Mirchi Salan', price: 139 }, alternate: { name: 'Paneer Tikka Rice Bowl', price: 145 } },
        },
      },
      {
        id: 'punjabi-dhaba',
        name: 'Punjabi Dhaba Express',
        rating: 4.3,
        avgPrice: 139,
        baseJoined: 3,
        menuByDay: {
          Mon: { primary: { name: 'Chole Bhature + Lassi', price: 129 }, alternate: { name: 'Amritsari Kulcha + Chole', price: 139 } },
          Tue: { primary: { name: 'Butter Chicken / Paneer + 2 Naan', price: 149 }, alternate: { name: 'Dal Tadka + Jeera Rice', price: 125 } },
          Wed: { primary: { name: 'Punjabi Rajma + Rice + Papad', price: 129 }, alternate: { name: 'Sarson Saag + Makki Roti', price: 145 } },
          Thu: { primary: { name: 'Paneer Bhurji + 3 Tawa Roti', price: 139 }, alternate: { name: 'Mix Veg + Dal Fry Combo', price: 129 } },
          Fri: { primary: { name: 'Tandoori Chicken / Soya Chaap Meal', price: 149 }, alternate: { name: 'Kadai Veg + 2 Paratha', price: 135 } },
          Sat: { primary: { name: 'Dhaba Special Maharaja Thali', price: 149 }, alternate: { name: 'Chole Rice + Gulab Jamun', price: 135 } },
          Sun: { primary: { name: 'Chicken / Paneer Biryani Handi', price: 149 }, alternate: { name: 'Dal Makhani + Butter Naan', price: 139 } },
        },
      },
    ],
  },
  {
    id: 'dinner',
    label: 'Dinner',
    tabLabel: '🌙 Dinner (8:00 PM)',
    time: '8:00–8:15 PM',
    gate: 'Hostel Gate A',
    kitchens: [
      {
        id: 'ghar-ka-khana',
        name: 'Ghar Ka Khana Co.',
        rating: 4.5,
        avgPrice: 119,
        baseJoined: 4,
        menuByDay: {
          Mon: { primary: { name: 'Dal Makhani + 3 Roti + Salad', price: 119 }, alternate: { name: 'Yellow Dal + Rice + Bhindi', price: 109 } },
          Tue: { primary: { name: 'Palak Paneer + 3 Phulka', price: 125 }, alternate: { name: 'Aloo Matar + 3 Roti', price: 109 } },
          Wed: { primary: { name: 'Homestyle Khichdi + Curd + Papad', price: 99 }, alternate: { name: 'Veg Tehri + Raita', price: 109 } },
          Thu: { primary: { name: 'Chana Masala + 3 Tawa Roti', price: 115 }, alternate: { name: 'Egg / Paneer Curry + Rice', price: 129 } },
          Fri: { primary: { name: 'Paneer Butter Masala + 2 Paratha', price: 135 }, alternate: { name: 'Malai Kofta + 3 Roti', price: 139 } },
          Sat: { primary: { name: 'Baingan Bharta + Dal + 3 Roti', price: 119 }, alternate: { name: 'Veg Fried Rice + Manchurian', price: 125 } },
          Sun: { primary: { name: 'Sunday Comfort Thali + Sweet', price: 139 }, alternate: { name: 'Pindi Chole + Jeera Rice', price: 125 } },
        },
      },
      {
        id: 'roll-and-bowl',
        name: 'Roll & Bowl Kitchen',
        rating: 4.4,
        avgPrice: 129,
        baseJoined: 2,
        menuByDay: {
          Mon: { primary: { name: 'Paneer Tikka Wrap + Mint Dip', price: 119 }, alternate: { name: 'Veg Falafel Bowl', price: 129 } },
          Tue: { primary: { name: 'Peri-Peri Chicken / Paneer Rice Bowl', price: 139 }, alternate: { name: 'Mexican Burrito Bowl', price: 145 } },
          Wed: { primary: { name: 'Veg Hakka Noodles + Chilli Paneer', price: 129 }, alternate: { name: 'Schezwan Fried Rice Bowl', price: 125 } },
          Thu: { primary: { name: 'Double Egg / Paneer Kathi Roll + Drink', price: 119 }, alternate: { name: 'BBQ Soya Chaap Wrap', price: 125 } },
          Fri: { primary: { name: 'Herb Rice + Makhani Gravy Bowl', price: 135 }, alternate: { name: 'Loaded Pasta + Garlic Bread', price: 139 } },
          Sat: { primary: { name: 'Crispy Chicken / Paneer Burger + Fries', price: 139 }, alternate: { name: 'Cheesy Nachos + Wrap Combo', price: 135 } },
          Sun: { primary: { name: 'Teriyaki Tofu / Paneer Bowl', price: 139 }, alternate: { name: '2x Classic Rolls Combo', price: 129 } },
        },
      },
    ],
  },
]

const PREVIEW_DAYS: DayKey[] = ['Mon', 'Tue', 'Wed']

export default function CampusBuddy({ name: _name }: { name?: string }) {
  const [paused, setPaused] = useState(false)
  const [durationMode, setDurationMode] = useState<DurationMode>('weekly')
  const [customDays, setCustomDays] = useState(5)
  const [selectedDays, setSelectedDays] = useState<DayKey[]>([
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
  ])
  const [selectedMeals, setSelectedMeals] = useState<MealSlotId[]>([
    'breakfast',
    'lunch',
  ])
  const [selectedKitchens, setSelectedKitchens] = useState<Record<MealSlotId, string>>({
    breakfast: 'campus-tiffin',
    lunch: 'homestyle-rasoi',
    dinner: 'ghar-ka-khana',
  })
  const [activeKitchenTab, setActiveKitchenTab] = useState<MealSlotId>('breakfast')
  const [activeMenuTab, setActiveMenuTab] = useState<MealSlotId>('breakfast')
  const [swappedKeys, setSwappedKeys] = useState<string[]>([])
  const [skippedKeys, setSkippedKeys] = useState<string[]>([])
  const [activated, setActivated] = useState(false)

  const toggleDay = (dayKey: DayKey) => {
    setActivated(false)
    setSelectedDays(prev => {
      const next = prev.includes(dayKey)
        ? prev.filter(d => d !== dayKey)
        : [...prev, dayKey]
      return WEEKDAYS.map(w => w.key).filter(k => next.includes(k))
    })
  }

  const applyPattern = (daysList: DayKey[]) => {
    setActivated(false)
    setSelectedDays(daysList)
  }

  const toggleMeal = (slotId: MealSlotId) => {
    setActivated(false)
    setSelectedMeals(prev => {
      const exists = prev.includes(slotId)
      const next = exists ? prev.filter(m => m !== slotId) : [...prev, slotId]
      if (!exists) {
        setActiveMenuTab(slotId)
      } else if (activeMenuTab === slotId && next.length > 0) {
        setActiveMenuTab(next[0])
      }
      return next
    })
  }

  const selectKitchen = (slotId: MealSlotId, kitchenId: string) => {
    setActivated(false)
    setSelectedKitchens(prev => ({ ...prev, [slotId]: kitchenId }))
    if (!selectedMeals.includes(slotId)) {
      setSelectedMeals(prev => [...prev, slotId])
      setActiveMenuTab(slotId)
    }
  }

  const toggleSwap = (rowKey: string) => {
    setActivated(false)
    setSwappedKeys(prev =>
      prev.includes(rowKey) ? prev.filter(x => x !== rowKey) : [...prev, rowKey]
    )
  }

  const toggleSkip = (rowKey: string) => {
    setActivated(false)
    setSkippedKeys(prev =>
      prev.includes(rowKey) ? prev.filter(x => x !== rowKey) : [...prev, rowKey]
    )
  }

  const totalSpanDays =
    durationMode === 'weekly' ? 7 : durationMode === 'monthly' ? 30 : customDays

  const activeDaysCount = useMemo(() => {
    if (selectedDays.length === 0) return 0
    if (durationMode === 'weekly') return selectedDays.length
    return Math.max(1, Math.round((totalSpanDays * selectedDays.length) / 7))
  }, [durationMode, totalSpanDays, selectedDays])

  // All scheduled rows across all included meal slots (for summary calculation)
  const allMenuRows = useMemo(() => {
    const rows: {
      rowKey: string
      day: DayKey
      slotId: MealSlotId
      slotLabel: string
      kitchenName: string
      primary: DishOption
      alternate: DishOption
    }[] = []

    for (const slot of MEAL_SLOTS) {
      if (!selectedMeals.includes(slot.id)) continue
      const kitchen =
        slot.kitchens.find(k => k.id === selectedKitchens[slot.id]) ||
        slot.kitchens[0]
      for (const day of selectedDays) {
        const dayDish = kitchen.menuByDay[day]
        rows.push({
          rowKey: `${slot.id}-${day}`,
          day,
          slotId: slot.id,
          slotLabel: slot.label,
          kitchenName: kitchen.name,
          primary: dayDish.primary,
          alternate: dayDish.alternate,
        })
      }
    }
    return rows
  }, [selectedMeals, selectedKitchens, selectedDays])

  const effectiveMenuTab = selectedMeals.includes(activeMenuTab)
    ? activeMenuTab
    : selectedMeals[0] || null

  const scopedMenuRows = useMemo(() => {
    if (!effectiveMenuTab) return []
    return allMenuRows.filter(row => row.slotId === effectiveMenuTab)
  }, [allMenuRows, effectiveMenuTab])

  const pricing = useMemo(() => {
    const durationMultiplier =
      durationMode === 'weekly' || selectedDays.length === 0
        ? 1
        : activeDaysCount / selectedDays.length

    let totalWeeklyMenuPrice = 0
    let skippedExactSum = 0
    let skippedCount = 0

    for (const row of allMenuRows) {
      const isSwapped = swappedKeys.includes(row.rowKey)
      const isSkipped = skippedKeys.includes(row.rowKey)
      const dish = isSwapped ? row.alternate : row.primary
      totalWeeklyMenuPrice += dish.price
      if (isSkipped) {
        skippedCount += 1
        skippedExactSum += dish.price
      }
    }

    const scaledBase = Math.round(totalWeeklyMenuPrice * durationMultiplier)
    const mealsSubtotal = Math.max(0, scaledBase - skippedExactSum)
    const studentDiscount = Math.round(mealsSubtotal * 0.15)

    const effectiveMealCount = Math.max(
      0,
      Math.round(allMenuRows.length * durationMultiplier) - skippedCount
    )

    const batchedDropUnlocked = MEAL_SLOTS.some(slot => {
      if (!selectedMeals.includes(slot.id)) return false
      const kitchen =
        slot.kitchens.find(k => k.id === selectedKitchens[slot.id]) ||
        slot.kitchens[0]
      return Math.min(5, kitchen.baseJoined + 1) >= 5
    })

    const deliveryFee = batchedDropUnlocked ? 0 : effectiveMealCount * 15
    const totalPayable = Math.max(0, mealsSubtotal - studentDiscount + deliveryFee)
    const perMealCost =
      effectiveMealCount > 0 ? Math.round(totalPayable / effectiveMealCount) : 0

    return {
      effectiveMealCount,
      skippedCount,
      mealsSubtotal,
      studentDiscount,
      batchedDropUnlocked,
      deliveryFee,
      totalPayable,
      perMealCost,
    }
  }, [
    durationMode,
    selectedDays.length,
    activeDaysCount,
    allMenuRows,
    swappedKeys,
    skippedKeys,
    selectedMeals,
    selectedKitchens,
  ])

  const activeSlotObj =
    MEAL_SLOTS.find(s => s.id === activeKitchenTab) || MEAL_SLOTS[0]
  const isActiveSlotIncluded = selectedMeals.includes(activeSlotObj.id)

  const isWeekdaysPattern =
    selectedDays.length === 5 &&
    (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as DayKey[]).every(d =>
      selectedDays.includes(d)
    )
  const isAllDaysPattern = selectedDays.length === 7
  const isMwfPattern =
    selectedDays.length === 3 &&
    (['Mon', 'Wed', 'Fri'] as DayKey[]).every(d => selectedDays.includes(d))

  return (
    <div className="pt-3 space-y-6 animate-in-up">
      {/* 1. Compact Header Row */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-brand">
              CAMPUS BUDDY
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold text-veg">
              <Check size={12} strokeWidth={3} />
              Verified Student
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold text-ink sm:text-3xl">
            Schedule your campus meals
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            One fixed hostel-gate drop. Zero daily ordering hassle. Skip any day before 10 PM.
          </p>
        </div>

        {/* Single Pause Plan Toggle Switch */}
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-2.5 shadow-card">
          <span className="text-sm font-bold text-ink">Pause Plan</span>
          <button
            type="button"
            role="switch"
            aria-checked={paused}
            aria-label="Pause Plan"
            onClick={() => {
              setPaused(p => !p)
              setActivated(false)
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              paused ? 'bg-amber-500' : 'bg-gray-200'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                paused ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </header>

      <FoodMcpDiscovery />

      {/* Subtle Amber Paused Banner */}
      {paused && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"
        >
          <PauseCircle size={18} className="shrink-0 text-amber-600" />
          <span>
            Plan Paused — Your upcoming drops are on hold. Toggle &quot;Pause Plan&quot; off whenever you&apos;re back on campus.
          </span>
        </div>
      )}

      {/* 2. Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.85fr_1fr] items-start">
        {/* LEFT COLUMN — 3 clean rounded white cards */}
        <div className="space-y-5">
          {/* Card A: 1. Choose Duration */}
          <section className="card space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
                <CalendarDays size={18} className="text-brand" />
                1. Choose Duration
              </h2>
              <span className="text-xs font-bold text-ink-muted">
                {activeDaysCount} active drop {activeDaysCount === 1 ? 'day' : 'days'}
              </span>
            </div>

            {/* Segmented Pill Selector */}
            <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-line bg-canvas p-1.5">
              {(
                [
                  { id: 'weekly', label: 'Weekly (7 days)' },
                  { id: 'monthly', label: 'Monthly (30 days)' },
                  { id: 'custom', label: 'Custom Days' },
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDurationMode(opt.id)
                    setActivated(false)
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                    durationMode === opt.id
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Custom Days Counter (2–14 days) */}
            {durationMode === 'custom' && (
              <div className="flex items-center justify-between rounded-xl border border-brand-border bg-brand-soft px-4 py-3">
                <div>
                  <p className="text-sm font-bold text-ink">Custom Schedule Length</p>
                  <p className="text-xs text-ink-secondary">
                    Choose between 2 and 14 days
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease custom days"
                    disabled={customDays <= 2}
                    onClick={() => {
                      setCustomDays(d => Math.max(2, d - 1))
                      setActivated(false)
                    }}
                    className="h-8 w-8 rounded-lg border border-brand-border bg-white font-extrabold text-ink disabled:opacity-40 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="min-w-[60px] text-center text-sm font-extrabold text-brand-dark tabular-nums">
                    {customDays} days
                  </span>
                  <button
                    type="button"
                    aria-label="Increase custom days"
                    disabled={customDays >= 14}
                    onClick={() => {
                      setCustomDays(d => Math.min(14, d + 1))
                      setActivated(false)
                    }}
                    className="h-8 w-8 rounded-lg border border-brand-border bg-white font-extrabold text-ink disabled:opacity-40 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            {/* Quick Day-Pattern Pills + Circular Mon–Sun Pills */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    applyPattern(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
                  }
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    isWeekdaysPattern
                      ? 'border-brand bg-brand-soft text-brand-dark'
                      : 'border-line bg-white text-ink-secondary hover:border-ink-muted'
                  }`}
                >
                  Weekdays (Mon–Fri)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyPattern(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
                  }
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    isAllDaysPattern
                      ? 'border-brand bg-brand-soft text-brand-dark'
                      : 'border-line bg-white text-ink-secondary hover:border-ink-muted'
                  }`}
                >
                  All Days
                </button>
                <button
                  type="button"
                  onClick={() => applyPattern(['Mon', 'Wed', 'Fri'])}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    isMwfPattern
                      ? 'border-brand bg-brand-soft text-brand-dark'
                      : 'border-line bg-white text-ink-secondary hover:border-ink-muted'
                  }`}
                >
                  MWF Early Class
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {WEEKDAYS.map(day => {
                  const active = selectedDays.includes(day.key)
                  return (
                    <button
                      key={day.key}
                      type="button"
                      aria-label={day.key}
                      aria-pressed={active}
                      onClick={() => toggleDay(day.key)}
                      className={`h-10 w-10 rounded-full border text-xs font-extrabold transition cursor-pointer flex items-center justify-center ${
                        active
                          ? 'border-brand bg-brand text-white shadow-sm'
                          : 'border-line bg-canvas text-ink-secondary hover:border-ink-muted'
                      }`}
                    >
                      {day.short}
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          {/* Card B: 2. Pick Meals & Kitchens (Tabbed) */}
          <section className="card space-y-4">
            <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
              <Utensils size={18} className="text-brand" />
              2. Pick Meals &amp; Kitchens
            </h2>

            {/* 3 Meal Slot Tabs */}
            <div className="flex flex-wrap gap-1.5 rounded-2xl border border-line bg-canvas p-1.5">
              {MEAL_SLOTS.map(slot => {
                const isTabActive = activeKitchenTab === slot.id
                const isIncluded = selectedMeals.includes(slot.id)
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setActiveKitchenTab(slot.id)}
                    className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                      isTabActive
                        ? 'bg-white text-ink shadow-sm border border-line'
                        : 'text-ink-secondary hover:text-ink border border-transparent'
                    }`}
                  >
                    <span>{slot.tabLabel}</span>
                    {isIncluded && (
                      <span
                        className="h-2 w-2 rounded-full bg-veg"
                        title="Included in plan"
                      />
                    )}
                  </button>
                )
              })}
            </div>

            {/* Active Tab Header: Include in my plan + Gate Info */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={13} className="text-brand" />
                  {activeSlotObj.time}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={13} className="text-brand" />
                  {activeSlotObj.gate}
                </span>
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs font-extrabold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActiveSlotIncluded}
                  onChange={() => toggleMeal(activeSlotObj.id)}
                  className="h-4 w-4 accent-brand cursor-pointer"
                />
                <span>Include in my plan</span>
              </label>
            </div>

            {/* Side-by-Side Partner Restaurant Preview Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {activeSlotObj.kitchens.map(kitchen => {
                const isSelected = selectedKitchens[activeSlotObj.id] === kitchen.id
                const joinedCount = Math.min(
                  5,
                  kitchen.baseJoined + (isActiveSlotIncluded && isSelected ? 1 : 0)
                )
                const unlocked = joinedCount >= 5
                const progressPct = Math.round((joinedCount / 5) * 100)
                const previewLine = PREVIEW_DAYS.map(
                  d => `${d}: ${kitchen.menuByDay[d].primary.name}`
                ).join(' • ')

                return (
                  <article
                    key={kitchen.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      isSelected && isActiveSlotIncluded
                        ? 'border-brand bg-brand-soft/40 ring-2 ring-brand/15'
                        : 'border-line bg-white hover:border-ink-muted'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Kitchen Name, Rating, Avg Price */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold text-ink">
                            {kitchen.name}
                          </h3>
                          <p className="mt-0.5 text-xs font-bold text-ink-secondary tabular-nums">
                            {rupees(kitchen.avgPrice)}/meal avg
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-veg shrink-0">
                          <Star size={11} className="fill-veg text-veg" />
                          {kitchen.rating}
                        </span>
                      </div>

                      {/* Batching Progress Bar */}
                      <div className="rounded-xl border border-line bg-white px-3 py-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span className={unlocked ? 'text-veg' : 'text-brand-dark'}>
                            {unlocked
                              ? `${joinedCount}/5 Unlocked! Free Delivery`
                              : `${joinedCount}/5 hostel students joined`}
                          </span>
                          <span className="tabular-nums text-ink-muted">
                            {progressPct}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div
                            style={{ width: `${progressPct}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${
                              unlocked ? 'bg-veg' : 'bg-brand'
                            }`}
                          />
                        </div>
                      </div>

                      {/* Compact Menu Preview */}
                      <div className="rounded-xl bg-canvas px-3 py-2.5 text-xs text-ink-secondary leading-relaxed">
                        <p>{previewLine}</p>
                        <p className="mt-1 font-bold text-brand-dark">+4 more days</p>
                      </div>
                    </div>

                    {/* Select Kitchen CTA */}
                    <button
                      type="button"
                      onClick={() => selectKitchen(activeSlotObj.id, kitchen.id)}
                      className={`mt-4 w-full rounded-xl py-2 text-xs font-extrabold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                        isSelected && isActiveSlotIncluded
                          ? 'bg-emerald-50 border border-emerald-300 text-veg'
                          : 'bg-brand text-white hover:bg-brand-dark'
                      }`}
                    >
                      {isSelected && isActiveSlotIncluded ? (
                        <>
                          <Check size={14} strokeWidth={3} />
                          Selected
                        </>
                      ) : (
                        'Select Kitchen'
                      )}
                    </button>
                  </article>
                )
              })}
            </div>
          </section>

          {/* Card C: 3. Customize Your Week's Menu (Scoped to 1 Meal Tab) */}
          <section className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
                <Sparkles size={18} className="text-brand" />
                3. Customize Your Week&apos;s Menu
              </h2>
            </div>

            {selectedMeals.length === 0 || selectedDays.length === 0 ? (
              <p className="rounded-xl border border-line bg-canvas p-4 text-sm text-ink-secondary">
                Include at least one meal slot and one weekday above to customize your menu.
              </p>
            ) : (
              <>
                {/* Segmented Tabs for Active Meal Slots */}
                <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-line bg-canvas p-1.5">
                  {MEAL_SLOTS.filter(s => selectedMeals.includes(s.id)).map(slot => {
                    const active = effectiveMenuTab === slot.id
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setActiveMenuTab(slot.id)}
                        className={`rounded-xl px-4 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                          active
                            ? 'bg-brand text-white shadow-sm'
                            : 'text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {slot.label} ({selectedDays.length})
                      </button>
                    )
                  })}
                </div>

                {/* Scoped Menu Rows for the Active Meal Tab */}
                <div className="divide-y divide-line rounded-2xl border border-line bg-white">
                  {scopedMenuRows.map(row => {
                    const isSwapped = swappedKeys.includes(row.rowKey)
                    const isSkipped = skippedKeys.includes(row.rowKey)
                    const dish = isSwapped ? row.alternate : row.primary

                    return (
                      <div
                        key={row.rowKey}
                        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition ${
                          isSkipped ? 'bg-canvas/70' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-bold uppercase text-ink-secondary">
                              {row.day}
                            </span>
                            <span className="text-[11px] font-bold text-brand-dark">
                              {row.kitchenName}
                            </span>
                            {isSwapped && !isSkipped && (
                              <span className="rounded-md bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-dark">
                                Swapped
                              </span>
                            )}
                            {isSkipped && (
                              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                Rolled over to plan credit
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-1 text-sm font-bold ${
                              isSkipped ? 'line-through text-ink-muted' : 'text-ink'
                            }`}
                          >
                            {dish.name}{' '}
                            <span className="font-extrabold text-ink-secondary tabular-nums">
                              {rupees(dish.price)}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isSkipped}
                            onClick={() => toggleSwap(row.rowKey)}
                            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              isSwapped && !isSkipped
                                ? 'border-brand bg-brand-soft text-brand-dark'
                                : 'border-line bg-white text-ink-secondary hover:border-ink-muted'
                            }`}
                          >
                            <ArrowLeftRight size={12} />
                            Swap
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSkip(row.rowKey)}
                            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                              isSkipped
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : 'border-line bg-white text-ink-secondary hover:border-ink-muted'
                            }`}
                          >
                            <SkipForward size={12} />
                            {isSkipped ? 'Undo Skip' : 'Skip'}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            <p className="text-xs font-medium text-ink-muted flex items-center gap-1.5">
              <Clock size={13} className="text-brand" />
              10:00 PM nightly cutoff to swap or skip tomorrow&apos;s meal.
            </p>
          </section>
        </div>

        {/* RIGHT COLUMN — Sticky White Summary Card */}
        <aside className="card lg:sticky lg:top-24 space-y-4">
          <div className="border-b border-line pb-3">
            <h2 className="text-lg font-extrabold text-ink">Your Plan Summary</h2>
            <p className="text-xs text-ink-secondary">
              Combined total across all included meal slots
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-secondary">Duration</span>
              <span className="font-bold text-ink">
                {durationMode === 'weekly'
                  ? 'Weekly (7 days)'
                  : durationMode === 'monthly'
                    ? 'Monthly (30 days)'
                    : `Custom (${customDays} days)`}{' '}
                · {activeDaysCount}d
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-secondary">Active Meals</span>
              <span className="font-bold text-ink tabular-nums">
                {selectedMeals.length}{' '}
                {selectedMeals.length === 1 ? 'slot' : 'slots'} ·{' '}
                {pricing.effectiveMealCount}{' '}
                {pricing.effectiveMealCount === 1 ? 'meal' : 'meals'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-secondary">Skipped days/meals</span>
              <span className="font-bold text-ink tabular-nums">
                {pricing.skippedCount}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-line pt-3 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-secondary">Meals Subtotal</span>
              <span className="font-semibold text-ink tabular-nums">
                {rupees(pricing.mealsSubtotal)}
              </span>
            </div>
            <div className="flex justify-between text-veg">
              <span>Campus Student Discount (15% off)</span>
              <span className="font-bold tabular-nums">
                −{rupees(pricing.studentDiscount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-secondary">Delivery Fee</span>
              {pricing.batchedDropUnlocked ? (
                <span className="font-bold text-veg text-right">
                  ₹0 (Batched Drop Unlocked)
                </span>
              ) : (
                <span className="font-semibold text-ink tabular-nums">
                  {rupees(pricing.deliveryFee)} (₹15/meal)
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-line pt-3">
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
                Total Payable
              </span>
              <span className="text-2xl font-extrabold text-ink tabular-nums">
                {rupees(pricing.totalPayable)}
              </span>
            </div>
            {pricing.perMealCost > 0 && (
              <span className="rounded-full bg-brand-soft border border-brand-border px-3 py-1 text-xs font-extrabold text-brand-dark tabular-nums">
                {rupees(pricing.perMealCost)}/meal
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={paused || pricing.effectiveMealCount === 0}
            onClick={() => setActivated(true)}
            className="btn-primary w-full"
          >
            Activate Meal Schedule
          </button>

          {activated && !paused && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-veg"
            >
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span>Schedule Active — First drop tomorrow at 8:00 AM</span>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
