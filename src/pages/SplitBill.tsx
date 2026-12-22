import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Plus,
  Receipt,
  Share2,
  Trash2,
  Users,
} from 'lucide-react'
import { useStored } from '../services/logic'

type Method = 'equal' | 'custom' | 'itemwise' | 'percentage'
type Status = 'paid' | 'pending' | 'requested'

interface Participant {
  id: string
  name: string
  organiser: boolean
  status: Status
  custom: number
  percentage: number
}

interface LineItem {
  id: string
  name: string
  price: number
  qty: number
  assigned: string[]
}

interface OrderPreset {
  id: string
  pillLabel: string
  title: string
  total: number
  items: Omit<LineItem, 'assigned'>[]
}

const ORDER_PRESETS: OrderPreset[] = [
  {
    id: 'exam-pack',
    pillLabel: 'Exam-Over Pack (₹1,899)',
    title: 'Exam-Over Pizza & Cake Pack',
    total: 1899,
    items: [
      { id: 'ex-1', name: '2 Medium Veg Pizzas', price: 550, qty: 1 },
      { id: 'ex-2', name: '2 Medium Chicken Pizzas', price: 699, qty: 1 },
      { id: 'ex-3', name: 'Chocolate Truffle Cake (500g)', price: 450, qty: 1 },
      { id: 'ex-4', name: '8x Cold Drinks (250ml)', price: 200, qty: 1 },
    ],
  },
  {
    id: 'movie-box',
    pillLabel: 'Movie Night Box (₹899)',
    title: 'Movie Night Munchies Box',
    total: 899,
    items: [
      { id: 'mv-1', name: '2 Crispy Veg Burgers', price: 260, qty: 1 },
      { id: 'mv-2', name: '2 Chicken Burgers', price: 320, qty: 1 },
      { id: 'mv-3', name: 'Loaded Cheese Fries + Popcorn', price: 199, qty: 1 },
      { id: 'mv-4', name: '4x Virgin Mojito', price: 120, qty: 1 },
    ],
  },
  {
    id: 'olive-crust',
    pillLabel: 'Olive & Crust Dinner (₹1,800)',
    title: 'Olive & Crust Dinner',
    total: 1800,
    items: [
      { id: 'oc-1', name: 'Farmhouse Sourdough Pizza (12")', price: 460, qty: 1 },
      { id: 'oc-2', name: 'Spicy Pepperoni Pizza (12")', price: 540, qty: 1 },
      { id: 'oc-3', name: 'Arrabbiata Penne Bake', price: 340, qty: 1 },
      { id: 'oc-4', name: 'Garlic Bread & Tiramisu Jars', price: 460, qty: 1 },
    ],
  },
]

const paise = (n: number) => Math.round(n * 100)
const fromPaise = (n: number) => n / 100
const rupees = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

const DEFAULT_PARTICIPANTS: Participant[] = [
  { id: 'p1', name: 'Aarav', organiser: true, status: 'paid', custom: 633, percentage: 34 },
  { id: 'p2', name: 'Meera', organiser: false, status: 'pending', custom: 633, percentage: 33 },
  { id: 'p3', name: 'Kabir', organiser: false, status: 'requested', custom: 633, percentage: 33 },
]

export default function SplitBill() {
  const [title, setTitle] = useStored('sc-split-title', 'Exam-Over Pizza & Cake Pack')
  const [total, setTotal] = useStored('sc-split-total', 1899)
  const [method, setMethod] = useStored<Method>('sc-split-method', 'equal')
  const [participants, setParticipants] = useStored<Participant[]>(
    'sc-split-participants',
    DEFAULT_PARTICIPANTS
  )
  const [items, setItems] = useStored<LineItem[]>('sc-split-items', [
    { id: 'ex-1', name: '2 Medium Veg Pizzas', price: 550, qty: 1, assigned: ['p1', 'p2', 'p3'] },
    { id: 'ex-2', name: '2 Medium Chicken Pizzas', price: 699, qty: 1, assigned: ['p1', 'p3'] },
    { id: 'ex-3', name: 'Chocolate Truffle Cake (500g)', price: 450, qty: 1, assigned: ['p1', 'p2', 'p3'] },
    { id: 'ex-4', name: '8x Cold Drinks (250ml)', price: 200, qty: 1, assigned: ['p1', 'p2', 'p3'] },
  ])
  const [activePreset, setActivePreset] = useState<string>('exam-pack')
  const [toast, setToast] = useState('')

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => {
      setToast(curr => (curr === msg ? '' : curr))
    }, 2600)
  }

  const applyPreset = (preset: OrderPreset) => {
    setActivePreset(preset.id)
    setTitle(preset.title)
    setTotal(preset.total)
    const allIds = participants.map(p => p.id)
    setItems(preset.items.map(it => ({ ...it, assigned: allIds })))
    const equalShare = Math.round(preset.total / Math.max(1, participants.length))
    setParticipants(prev =>
      prev.map(p => ({ ...p, custom: equalShare }))
    )
  }

  const shares = useMemo(() => {
    if (!participants.length) return [] as number[]
    if (method === 'equal') {
      const unit = paise(total) / participants.length
      const base = Math.floor(unit)
      const rem = paise(total) - base * participants.length
      return participants.map((_, i) => fromPaise(base + (i < rem ? 1 : 0)))
    }
    if (method === 'custom') {
      return participants.map(p => Math.max(0, Number(p.custom) || 0))
    }
    if (method === 'percentage') {
      const sum = participants.reduce((a, p) => a + Math.max(0, Number(p.percentage) || 0), 0)
      if (sum <= 0) return participants.map(() => 0)
      const values = participants.map(p =>
        fromPaise(Math.floor((paise(total) * Math.max(0, Number(p.percentage) || 0)) / sum))
      )
      const remainder = paise(total) - paise(values.reduce((a, b) => a + b, 0))
      const order = participants
        .map((p, i) => ({
          i,
          frac: ((Math.max(0, Number(p.percentage) || 0) / sum) * paise(total)) % 1,
        }))
        .sort((a, b) => b.frac - a.frac)
      for (let i = 0; i < remainder; i++) {
        const idx = order[i % order.length].i
        values[idx] = fromPaise(paise(values[idx]) + 1)
      }
      return values
    }
    // Item-wise split
    const raw = participants.map(p => {
      const totalForPerson = items.reduce((sum, item) => {
        if (!item.assigned.includes(p.id) || item.assigned.length === 0) return sum
        return sum + (item.price * item.qty) / item.assigned.length
      }, 0)
      return paise(totalForPerson)
    })
    const rawSum = raw.reduce((a, b) => a + b, 0)
    if (rawSum <= 0) return participants.map(() => 0)
    const scaled = raw.map(n => Math.floor((n * paise(total)) / rawSum))
    const remainder = paise(total) - scaled.reduce((a, b) => a + b, 0)
    const order = raw
      .map((n, i) => ({
        i,
        frac: (n * paise(total)) / rawSum - Math.floor((n * paise(total)) / rawSum),
      }))
      .sort((a, b) => b.frac - a.frac)
    for (let i = 0; i < remainder; i++) {
      scaled[order[i % order.length].i] += 1
    }
    return scaled.map(fromPaise)
  }, [participants, method, total, items])

  const customSum = useMemo(
    () => participants.reduce((sum, p) => sum + Math.max(0, Number(p.custom) || 0), 0),
    [participants]
  )
  const percentSum = useMemo(
    () => participants.reduce((sum, p) => sum + Math.max(0, Number(p.percentage) || 0), 0),
    [participants]
  )

  // Collection Summary exact math: Collected = sum of shares where status === 'paid'
  const collected = useMemo(
    () =>
      participants.reduce(
        (sum, p, idx) => (p.status === 'paid' ? sum + (shares[idx] || 0) : sum),
        0
      ),
    [participants, shares]
  )
  const remaining = Math.max(0, total - collected)
  const collectedPct = total > 0 ? Math.min(100, Math.round((collected / total) * 100)) : 0

  const organiser = participants.find(p => p.organiser) || participants[0]
  const organiserName = organiser?.name?.trim() || 'Aarav'

  const debts = participants
    .map((p, idx) => ({ participant: p, share: shares[idx] || 0 }))
    .filter(
      ({ participant, share }) =>
        participant.id !== organiser?.id && participant.status !== 'paid' && share > 0
    )

  const addPerson = () => {
    const nextIndex = participants.length + 1
    const newId = `p-${Date.now()}`
    const defaultShare = Math.round(total / nextIndex)
    setParticipants(prev => [
      ...prev,
      {
        id: newId,
        name: `Friend ${nextIndex}`,
        organiser: false,
        status: 'pending',
        custom: defaultShare,
        percentage: Math.round(100 / nextIndex),
      },
    ])
  }

  const removePerson = (id: string) => {
    if (participants.length <= 1) return
    setParticipants(prev => prev.filter(p => p.id !== id))
    setItems(prev =>
      prev.map(it => ({ ...it, assigned: it.assigned.filter(pid => pid !== id) }))
    )
  }

  const updateParticipant = (id: string, patch: Partial<Participant>) => {
    setParticipants(prev => prev.map(p => (p.id === id ? { ...p, ...patch } : p)))
  }

  const toggleItemAssignee = (itemId: string, personId: string) => {
    setItems(prev =>
      prev.map(it => {
        if (it.id !== itemId) return it
        const exists = it.assigned.includes(personId)
        return {
          ...it,
          assigned: exists
            ? it.assigned.filter(id => id !== personId)
            : [...it.assigned, personId],
        }
      })
    )
  }

  const handleRemind = (p: Participant, share: number) => {
    const upiLink = `upi://pay?pa=campus@swiggy&pn=${encodeURIComponent(organiserName)}&am=${Math.round(share)}&tn=${encodeURIComponent(title)}`
    navigator.clipboard?.writeText(upiLink).catch(() => {})
    updateParticipant(p.id, { status: 'requested' })
    showToast(`UPI reminder link copied for ${p.name} (${rupees(share)})`)
  }

  const handleShareWhatsApp = () => {
    const summaryText = `Swiggy Campus Split · ${title} (${rupees(total)}). Pay your share to ${organiserName}: https://swiggy-campus.demo/split`
    navigator.clipboard?.writeText(summaryText).catch(() => {})
    showToast('Demo split link copied!')
  }

  return (
    <div className="pt-3 space-y-6 animate-in-up">
      {/* 1. Header Row */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-brand">
            GROUP CHECKOUT
          </span>
          <h1 className="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">
            Split Bill
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Auto-split your Swiggy order and collect shares via UPI—zero awkward follow-ups.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-2xl border border-line bg-white px-4 py-2 text-xs font-extrabold text-ink shadow-card">
          <Users size={14} className="text-brand" />
          <span>
            {participants.length} {participants.length === 1 ? 'person' : 'people'}
          </span>
          <span className="text-ink-muted">·</span>
          <span className="text-brand-dark max-w-[180px] truncate">{title}</span>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-xs font-bold text-white shadow-elevated animate-in-up"
        >
          <CheckCircle2 size={15} className="text-brand" />
          <span>{toast}</span>
        </div>
      )}

      {/* 2. Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.85fr_1fr] items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-5">
          {/* Card A: 1. Select Order or Custom Bill */}
          <section className="card space-y-4">
            <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
              <Receipt size={18} className="text-brand" />
              1. Select Order or Custom Bill
            </h2>

            <div className="flex flex-wrap gap-2">
              {ORDER_PRESETS.map(preset => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    activePreset === preset.id
                      ? 'border-brand bg-brand-soft text-brand-dark'
                      : 'border-line bg-canvas text-ink-secondary hover:border-ink-muted'
                  }`}
                >
                  {preset.pillLabel}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setActivePreset('custom')}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  activePreset === 'custom'
                    ? 'border-brand bg-brand-soft text-brand-dark'
                    : 'border-line bg-canvas text-ink-secondary hover:border-ink-muted'
                }`}
              >
                Custom Bill
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                Expense Name
                <input
                  type="text"
                  value={title}
                  onChange={e => {
                    setTitle(e.target.value)
                    setActivePreset('custom')
                  }}
                  className="field text-sm font-semibold text-ink"
                />
              </label>

              <label className="block text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                Total Bill (₹)
                <input
                  type="number"
                  min={0}
                  value={total}
                  onChange={e => {
                    setTotal(Math.max(0, Number(e.target.value) || 0))
                    setActivePreset('custom')
                  }}
                  className="field text-sm font-extrabold text-ink tabular-nums"
                />
              </label>
            </div>
          </section>

          {/* Card B: 2. Choose Split Method */}
          <section className="card space-y-4">
            <h2 className="text-lg font-extrabold text-ink">
              2. Choose Split Method
            </h2>

            <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-line bg-canvas p-1.5">
              {(
                [
                  { id: 'equal', label: 'Equal Split' },
                  { id: 'custom', label: 'Custom Amount' },
                  { id: 'itemwise', label: 'Item-wise' },
                  { id: 'percentage', label: 'Percentage' },
                ] as const
              ).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                    method === m.id
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {method === 'equal' && (
              <p className="rounded-xl border border-line bg-canvas px-4 py-3 text-xs font-semibold text-ink-secondary">
                Dividing <strong className="text-ink">{rupees(total)}</strong> evenly across{' '}
                <strong className="text-ink">{participants.length}</strong>{' '}
                {participants.length === 1 ? 'person' : 'people'} (~
                <strong className="text-brand-dark">
                  {rupees(Math.round(total / Math.max(1, participants.length)))}
                </strong>
                /person).
              </p>
            )}

            {method === 'custom' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {participants.map(p => (
                    <label
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-bold text-ink"
                    >
                      <span className="truncate">{p.name}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-xs text-ink-muted">₹</span>
                        <input
                          type="number"
                          min={0}
                          aria-label={`Custom amount for ${p.name}`}
                          value={p.custom}
                          onChange={e =>
                            updateParticipant(p.id, {
                              custom: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-24 rounded-lg border border-line bg-white px-2.5 py-1 text-right text-sm font-extrabold tabular-nums outline-none focus:border-brand"
                        />
                      </div>
                    </label>
                  ))}
                </div>
                {Math.round(customSum) !== Math.round(total) && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900">
                    <AlertTriangle size={15} className="shrink-0 text-amber-600" />
                    <span>
                      Custom amounts sum to {rupees(customSum)} (Bill is {rupees(total)} —{' '}
                      {customSum < total
                        ? `${rupees(total - customSum)} short`
                        : `${rupees(customSum - total)} over`}
                      )
                    </span>
                  </div>
                )}
              </div>
            )}

            {method === 'percentage' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {participants.map((p, idx) => (
                    <label
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-bold text-ink"
                    >
                      <div className="min-w-0">
                        <span className="block truncate">{p.name}</span>
                        <span className="text-xs font-semibold text-brand-dark tabular-nums">
                          {rupees(shares[idx] || 0)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`Percentage for ${p.name}`}
                          value={p.percentage}
                          onChange={e =>
                            updateParticipant(p.id, {
                              percentage: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-20 rounded-lg border border-line bg-white px-2.5 py-1 text-right text-sm font-extrabold tabular-nums outline-none focus:border-brand"
                        />
                        <span className="text-xs text-ink-muted">%</span>
                      </div>
                    </label>
                  ))}
                </div>
                {Math.round(percentSum) !== 100 && (
                  <p className="text-xs font-semibold text-amber-700">
                    Percentages currently total {percentSum}% (auto-normalized to {rupees(total)}).
                  </p>
                )}
              </div>
            )}

            {method === 'itemwise' && (
              <div className="divide-y divide-line rounded-2xl border border-line bg-white">
                {items.map(item => (
                  <div key={item.id} className="p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-bold text-ink">
                        {item.name} {item.qty > 1 ? `× ${item.qty}` : ''}
                      </span>
                      <span className="font-extrabold text-ink tabular-nums">
                        {rupees(item.price * item.qty)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {participants.map(p => {
                        const assigned = item.assigned.includes(p.id)
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => toggleItemAssignee(item.id, p.id)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                              assigned
                                ? 'border-brand bg-brand-soft text-brand-dark'
                                : 'border-line bg-canvas text-ink-muted hover:border-ink-muted'
                            }`}
                          >
                            {assigned && <Check size={11} strokeWidth={3} />}
                            {p.name}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Card C: 3. Participants & Payment Status */}
          <section className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-ink">
                3. Participants &amp; Payment Status
              </h2>
              <button
                type="button"
                onClick={addPerson}
                className="btn-secondary !min-h-[36px] !px-3 !py-1.5 !text-xs"
              >
                <Plus size={14} />
                Add Person
              </button>
            </div>

            <div className="space-y-2.5">
              {participants.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-extrabold text-brand-dark border border-brand-border">
                      {(p.name.trim()[0] || '?').toUpperCase()}
                    </span>
                    <input
                      type="text"
                      aria-label={`Name for participant ${idx + 1}`}
                      value={p.name}
                      onChange={e => updateParticipant(p.id, { name: e.target.value })}
                      className="min-w-[110px] max-w-[170px] rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-ink outline-none focus:border-brand focus:bg-white"
                    />
                    {p.organiser && (
                      <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-brand-dark shrink-0">
                        Organiser
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-sm font-extrabold text-ink tabular-nums">
                      {rupees(shares[idx] || 0)}
                    </span>

                    <select
                      aria-label={`Payment status for ${p.name}`}
                      value={p.status}
                      onChange={e =>
                        updateParticipant(p.id, { status: e.target.value as Status })
                      }
                      className={`min-w-[125px] rounded-xl border px-3 py-1.5 text-xs font-extrabold outline-none cursor-pointer ${
                        p.status === 'paid'
                          ? 'border-emerald-200 bg-emerald-50 text-veg'
                          : p.status === 'requested'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-line bg-white text-ink-secondary'
                      }`}
                    >
                      <option value="paid">Paid</option>
                      <option value="pending">Pending</option>
                      <option value="requested">Requested</option>
                    </select>

                    <button
                      type="button"
                      aria-label={`Remove ${p.name}`}
                      disabled={participants.length <= 1}
                      onClick={() => removePerson(p.id)}
                      className="rounded-lg p-1.5 text-ink-muted hover:bg-white hover:text-nonveg disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (Sticky Summary Card) */}
        <aside className="card lg:sticky lg:top-24 space-y-4">
          <div className="border-b border-line pb-3">
            <h2 className="text-lg font-extrabold text-ink">Collection Summary</h2>
            <p className="text-xs text-ink-secondary">{title}</p>
          </div>

          {/* Progress Bar */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-xs font-bold">
              <span className="text-veg tabular-nums">
                Collected: {rupees(collected)} ({collectedPct}%)
              </span>
              <span className="text-ink-secondary tabular-nums">
                Remaining: {rupees(remaining)}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                style={{ width: `${collectedPct}%` }}
                className="h-full rounded-full bg-veg transition-all duration-300"
              />
            </div>
          </div>

          {/* Per-Person Share List & Quick Actions */}
          <div className="divide-y divide-line border-t border-line">
            {participants.map((p, idx) => {
              const share = shares[idx] || 0
              const isPaid = p.status === 'paid'
              return (
                <div key={p.id} className="py-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-extrabold text-brand-dark">
                        {(p.name.trim()[0] || '?').toUpperCase()}
                      </span>
                      <span className="text-sm font-bold text-ink truncate">
                        {p.name}
                      </span>
                      {p.organiser && (
                        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-brand-dark shrink-0">
                          Organiser
                        </span>
                      )}
                    </div>
                    <span className="text-sm font-extrabold text-ink tabular-nums shrink-0">
                      {rupees(share)}
                    </span>
                  </div>

                  {!isPaid ? (
                    <div className="flex items-center gap-2 pl-9">
                      <button
                        type="button"
                        onClick={() => handleRemind(p, share)}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink-secondary hover:border-brand hover:text-brand-dark transition cursor-pointer"
                      >
                        <Bell size={11} />
                        Remind
                      </button>
                      <button
                        type="button"
                        onClick={() => updateParticipant(p.id, { status: 'paid' })}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-veg hover:bg-emerald-100 transition cursor-pointer"
                      >
                        <Check size={11} strokeWidth={3} />
                        Mark Paid
                      </button>
                    </div>
                  ) : (
                    <p className="pl-9 text-[11px] font-bold text-veg">
                      ✓ Paid
                    </p>
                  )}
                </div>
              )
            })}
          </div>

          {/* Who Owes Whom Mini-Card */}
          <div className="rounded-2xl border border-line bg-canvas p-3.5 space-y-1.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Who Owes Whom
            </h3>
            {debts.length === 0 ? (
              <p className="text-xs font-bold text-veg">
                All settled up! No pending transfers.
              </p>
            ) : (
              <ul className="space-y-1">
                {debts.map(({ participant, share }) => (
                  <li
                    key={participant.id}
                    className="flex items-center justify-between text-xs font-bold text-ink"
                  >
                    <span>
                      {participant.name} → {organiserName}
                    </span>
                    <span className="text-brand-dark tabular-nums">
                      {rupees(share)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="btn-primary w-full"
          >
            <Share2 size={15} />
            Share Split Link on WhatsApp
          </button>
        </aside>
      </div>
    </div>
  )
}
