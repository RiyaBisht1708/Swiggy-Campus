import type { DecorationOption, MealSlot, PackItem } from '../types'

export const locations: { name: string; label: string; subtitle: string; shiftKm: number }[] = [
  { name: 'College Road', label: 'College Road', subtitle: 'Main Campus Gate, North Block', shiftKm: 0 },
  { name: 'Dayalbagh', label: 'Dayalbagh', subtitle: 'Hostel Zone & University Enclave', shiftKm: 1.2 },
  { name: 'Civil Lines', label: 'Civil Lines', subtitle: 'Metro Junction & Coaching Hub', shiftKm: 2.5 },
  { name: 'Sanjay Place', label: 'Sanjay Place', subtitle: 'Student Square & Library District', shiftKm: 0.8 },
]

export const occasions = [
  { id: 'Birthday', label: 'Birthday', icon: 'cake', defaultGuests: 8, defaultBudget: 3500 },
  { id: 'Freshers', label: 'Freshers', icon: 'sparkles', defaultGuests: 35, defaultBudget: 14000 },
  { id: 'Farewell', label: 'Farewell', icon: 'award', defaultGuests: 30, defaultBudget: 15000 },
  { id: 'Club event', label: 'Club event', icon: 'users', defaultGuests: 25, defaultBudget: 9500 },
  { id: 'Society gathering', label: 'Society gathering', icon: 'megaphone', defaultGuests: 40, defaultBudget: 16000 },
  { id: 'Date / anniversary', label: 'Date / anniversary', icon: 'heart', defaultGuests: 2, defaultBudget: 1800 },
  { id: 'Group outing', label: 'Group outing', icon: 'utensils', defaultGuests: 6, defaultBudget: 2800 },
] as const

export const decorations: DecorationOption[] = [
  {
    id: 'table-candle',
    name: 'Minimal Table Styling',
    description: 'Table runner, warm fairy lights, place cards, and dried floral centerpiece.',
    price: 399,
    category: 'Table',
  },
  {
    id: 'balloon-arch',
    name: 'Pastel Balloon Setup',
    description: '25-piece helium & arch cluster near your table with colour choice.',
    price: 599,
    category: 'Backdrop',
  },
  {
    id: 'birthday-kit',
    name: 'Birthday Celebration Kit',
    description: 'Foil banner, balloons, sparkler candles, cake knife, and photo props.',
    price: 849,
    category: 'Surprise',
  },
  {
    id: 'anniversary-setup',
    name: 'Anniversary Surprise Table',
    description: 'Rose petals, LED candles, bouquet (small), and reserved corner booth.',
    price: 999,
    category: 'Surprise',
  },
  {
    id: 'theme-decor',
    name: 'Custom Theme Backdrop',
    description: 'Full backdrop frame, neon-style signage (demo), balloons, and table mats.',
    price: 1699,
    category: 'Theme',
  },
  {
    id: 'greeting-card',
    name: 'Handwritten Message Card',
    description: 'Custom printed & signed keepsake card placed before guests arrive.',
    price: 99,
    category: 'Surprise',
  },
]

export const packItems: PackItem[] = [
  { id: 'pack-burger', name: 'Crispy Veg Burger', price: 85, veg: true, cat: 'Main' },
  { id: 'pack-chk-burger', name: 'Classic Chicken Burger', price: 115, veg: false, cat: 'Main' },
  { id: 'pack-roll', name: 'Paneer Tikka Roll', price: 95, veg: true, cat: 'Main' },
  { id: 'pack-samosa', name: 'Punjabi Samosa (2 pcs)', price: 40, veg: true, cat: 'Side' },
  { id: 'pack-fries', name: 'Salted Fries Box', price: 55, veg: true, cat: 'Side' },
  { id: 'pack-pastry', name: 'Choco Truffle Pastry', price: 65, veg: true, cat: 'Bakery' },
  { id: 'pack-donut', name: 'Glazed Donuts (2 pcs)', price: 80, veg: true, cat: 'Bakery' },
  { id: 'pack-drink', name: 'Chilled Cold Drink (250 ml)', price: 35, veg: true, cat: 'Drink' },
  { id: 'pack-frooti', name: 'Mango Juice Tetra', price: 25, veg: true, cat: 'Drink' },
  { id: 'pack-chips', name: 'Classic Salted Chips', price: 20, veg: true, cat: 'Side' },
]

export const packPresets = [
  {
    id: 'budget-society',
    name: 'Budget Society Box',
    description: 'Samosa, pastry, chips & juice — popular for club orientations.',
    itemIds: ['pack-samosa', 'pack-pastry', 'pack-chips', 'pack-frooti'],
  },
  {
    id: 'classic-freshers',
    name: 'Classic Freshers Pack',
    description: 'Veg burger, fries, pastry & cold drink.',
    itemIds: ['pack-burger', 'pack-fries', 'pack-pastry', 'pack-drink'],
  },
  {
    id: 'deluxe-celebration',
    name: 'Deluxe Celebration Box',
    description: 'Paneer roll, donuts, fries, cold drink & chips.',
    itemIds: ['pack-roll', 'pack-donut', 'pack-fries', 'pack-drink', 'pack-chips'],
  },
]

export const mealWindows: Record<MealSlot, { startHour: number; label: string; desc: string }> = {
  Breakfast: { startHour: 8, label: 'Breakfast', desc: '8:00 AM – 10:00 AM' },
  Lunch: { startHour: 13, label: 'Lunch', desc: '1:00 PM – 3:00 PM' },
  Snacks: { startHour: 17, label: 'Snacks', desc: '5:00 PM – 7:00 PM' },
  Dinner: { startHour: 20, label: 'Dinner', desc: '8:00 PM – 10:00 PM' },
}

export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

export const defaultTimeSlots = ['12:30 PM', '2:00 PM', '5:00 PM', '7:00 PM', '8:30 PM', '9:45 PM']

export const SERVICE_FEE_RATE = 0.05
export const GST_RATE = 0.05
export const BUDDY_DELIVERY_FEE = 20
