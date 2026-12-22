import { useEffect, useState } from 'react'
import type { Cat, Item, Restaurant } from './data'

export function useStored<T>(key: string, init: T) {
  const [v, set] = useState<T>(() => { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : init } catch { return init } })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* storage unavailable */ } }, [key, v])
  return [v, set] as const
}
export type Cart = Record<string, number>
export const rupees = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
export const total = (menu: Item[], cart: Cart) => menu.reduce((s, i) => s + i.price * (cart[i.name] || 0), 0)

/** Rule-based (not AI): picks only catalogue items, then trims to fit the budget. */
export function recommend(r: Restaurant, guests: number, budget: number, vegOnly: boolean) {
  const pick = (cats: Cat[], cheap: boolean) => {
    const cart: Cart = {}
    for (const c of cats) {
      const list = r.menu.filter(i => i.cat === c && (!vegOnly || i.veg)).sort((a, b) => a.price / a.serves - b.price / b.serves)
      const item = list[cheap ? 0 : Math.floor(list.length / 2)]
      if (item) cart[item.name] = Math.ceil((c === 'Starter' || c === 'Dessert' ? guests * 0.6 : guests) / item.serves)
    }
    return cart
  }
  const plans: [Cat[], boolean][] = [[['Starter', 'Main', 'Drink', 'Dessert'], false], [['Starter', 'Main', 'Drink', 'Dessert'], true], [['Main', 'Drink', 'Dessert'], true], [['Main', 'Drink'], true], [['Main'], true]]
  for (const [cats, cheap] of plans) {
    const cart = pick(cats, cheap)
    if (total(r.menu, cart) <= budget) return { cart, fits: true, why: `Covers ${cats.join(', ').toLowerCase()} for ${guests} guests within ${rupees(budget)}.` }
  }
  const cart = pick(['Main'], true)
  return { cart, fits: false, why: `Even mains alone exceed ${rupees(budget)} here. Reduce quantities, raise the budget or try a cheaper restaurant.` }
}
