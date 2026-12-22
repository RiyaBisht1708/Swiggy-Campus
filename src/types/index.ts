export type MenuCategory = 'Starter' | 'Main' | 'Dessert' | 'Drink' | 'Breakfast' | 'Snack'

export interface MenuItem {
  id: string
  name: string
  description: string
  price: number
  cat: MenuCategory
  serves: number
  veg: boolean
  popular?: boolean
  spicy?: boolean
  tags?: string[]
}

export interface EventPackage {
  id: string
  name: string
  description: string
  pricePerGuest: number
  minGuests: number
  veg: boolean
  includes: string[]
}

export interface Restaurant {
  id: string
  name: string
  tagline: string
  cuisine: string
  cuisines: string[]
  priceTier: 1 | 2 | 3 // 1: Budget, 2: Mid-range, 3: Premium
  avgCostForTwo: number
  rating: number
  reviews: number
  km: number
  area: string
  address: string
  openHours: string
  image: string
  seats: number
  minPartySize: number
  /** Explicit capabilities — never claim unsupported services */
  capabilities: {
    packed: boolean
    decor: boolean
    events: boolean
    tableReservation: boolean
    liveMusic?: boolean
    privateZone?: boolean
    outdoorSeating?: boolean
  }
  cutoffHours: number
  prepTimeMins: number
  studentOffer?: string
  slots: { time: string; available: boolean; seatsLeft: number }[]
  packages: EventPackage[]
  menu: MenuItem[]
}

export interface DecorationOption {
  id: string
  name: string
  description: string
  price: number
  category: 'Backdrop' | 'Table' | 'Surprise' | 'Theme'
}

export interface PackItem {
  id: string
  name: string
  price: number
  veg: boolean
  cat: 'Main' | 'Bakery' | 'Drink' | 'Side'
}

export type Cart = Record<string, number> // keyed by menuItem.id

export type CelebrationMode = '' | 'party' | 'cafe'
export type FoodArrangement = 'shared' | 'packed' | 'package'
export type BookingStatus = 'estimate' | 'quote_requested' | 'confirmed'
export type RequestStatus = 'not_sent' | 'pending' | 'accepted' | 'unavailable'

export interface ChatMessage {
  id: string
  me: boolean
  text: string
  at: string
  type?: 'text' | 'quote' | 'decor_request'
}

export interface CelebrationState {
  mode: CelebrationMode
  step: number
  occasion: string
  date: string
  time: string
  guests: number
  budget: number
  perHeadCap: number
  radius: number
  cuisine: string
  diet: 'all' | 'veg' | 'nonveg'
  packedOnly: boolean
  decorOnly: boolean
  notes: string
  rid: string
  foodArrangement: FoodArrangement
  selectedPackageId: string
  cart: Cart
  packItemIds: string[]
  decorIds: string[]
  customRequest: string
  slot: string
  status: BookingStatus
  requestStatus: RequestStatus
  recommendationSummary: string
  recommendationReasons: string[]
  recommendationWarnings: string[]
  sort: 'Recommended' | 'Nearest' | 'Lowest cost' | 'Highest rating' | 'Best value'
  chats: Record<string, ChatMessage[]>
  expenseId?: string
}

/* ==================== SPLIT BILL ==================== */

export type SplitMethod = 'equal' | 'custom' | 'itemwise' | 'percentage'
export type PaymentStatus = 'paid' | 'pending' | 'requested'

export interface SplitParticipant {
  id: string
  name: string
  isOrganiser: boolean
  customAmount: number // rupees (exact up to 2 decimals or integer)
  percentage: number // 0–100
  status: PaymentStatus
  paidAmount: number
}

export interface SplitLineItem {
  id: string
  name: string
  unitPrice: number
  qty: number
  assignedTo: string[] // participant IDs sharing this item
}

export interface SplitExpense {
  id: string
  title: string
  source: 'party' | 'cafe' | 'custom'
  restaurantName: string
  eventDate: string
  totalBill: number
  subtotal: number
  decorTotal: number
  serviceCharge: number
  tax: number
  method: SplitMethod
  participants: SplitParticipant[]
  items: SplitLineItem[]
  organiserCoveredAmount: number
  createdAt: string
  updatedAt: string
}

export interface SettlementTransfer {
  fromId: string
  fromName: string
  toId: string
  toName: string
  amount: number
}

/* ==================== CAMPUS BUDDY ==================== */

export type MealSlot = 'Breakfast' | 'Lunch' | 'Snacks' | 'Dinner'
export type MealStatus = 'Scheduled' | 'Preparing' | 'Out for delivery' | 'Delivered' | 'Skipped' | 'Paused'

export interface PlannedMeal {
  rid: string
  cart: Cart // keyed by menuItem.id
  hour: number
  date: string // YYYY-MM-DD
  skipped?: boolean
  notes?: string
}

export interface StudentProfile {
  verified: boolean
  college: string
  email: string
  verifiedAt?: string
}

export type StudentOfferKey = 'ten' | 'flat50' | 'combo40' | 'week15'
