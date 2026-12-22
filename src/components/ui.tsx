import type { ReactNode } from 'react'
import type { Item } from '../services/data'
import { Cart, rupees } from '../services/logic'

export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="block text-sm font-medium">{label}{children}</label>
export const Row = ({ k, v }: { k: string; v: ReactNode }) => <div className="flex justify-between gap-4 py-1"><span>{k}</span><b className="text-right">{v}</b></div>
export function MenuList({ menu, cart, onChange }: { menu: Item[]; cart: Cart; onChange: (c: Cart) => void }) {
  return <ul className="divide-y">{menu.map(i => {
    const q = cart[i.name] || 0
    return <li key={i.name} className="flex items-center justify-between gap-2 py-2">
      <span>{i.veg ? '🟢' : '🔴'} {i.name}<small className="block text-gray-600">{i.cat}, serves {i.serves}, {rupees(i.price)}</small></span>
      <span className="flex items-center gap-2"><button className="btn2" aria-label={`Remove ${i.name}`} disabled={!q} onClick={() => onChange({ ...cart, [i.name]: q - 1 })}>−</button><b>{q}</b><button className="btn2" aria-label={`Add ${i.name}`} onClick={() => onChange({ ...cart, [i.name]: q + 1 })}>+</button></span>
    </li>
  })}</ul>
}

export function Modal({ text, onYes, onNo }: { text: string; onYes: () => void; onNo: () => void }) {
  return <div className="fixed inset-0 z-20 grid place-items-center bg-black/40 p-4" onKeyDown={e => e.key === 'Escape' && onNo()}><div role="dialog" aria-modal="true" aria-label={text} className="card max-w-sm"><p className="mb-3 font-semibold">{text}</p><div className="flex gap-2"><button autoFocus className="btn2" onClick={onNo}>Go back</button><button className="btn" onClick={onYes}>Yes, confirm</button></div></div></div>
}
