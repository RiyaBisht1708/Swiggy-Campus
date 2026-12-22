import { restaurants, type Restaurant } from './data'
import { recommend, total, type Cart } from './logic'

export interface RecommendationRequest {
  guests: number
  budget: number
  radius: number
  cuisine?: string
  occasion?: string
  vegetarian?: boolean
  needsDecor?: boolean
  locationOffset?: number
}

export interface RestaurantRecommendation {
  restaurant: Restaurant
  distance: number
  menu: Cart
  foodTotal: number
  score: number
  reasons: string[]
  alternatives: string[]
}

export function getRestaurantRecommendations(request: RecommendationRequest): RestaurantRecommendation[] {
  const guests = Math.max(1, request.guests || 1)
  const budget = Math.max(0, request.budget || 0)
  return restaurants.map(restaurant => {
    const distance = Number((restaurant.km + (request.locationOffset || 0)).toFixed(1))
    const menuPlan = recommend(restaurant, guests, budget, Boolean(request.vegetarian))
    const foodTotal = total(restaurant.menu, menuPlan.cart)
    const capacity = restaurant.seats >= guests
    const cuisineMatch = !request.cuisine || request.cuisine === 'Any' || restaurant.cuisine.toLowerCase().includes(request.cuisine.toLowerCase())
    const decorMatch = !request.needsDecor || restaurant.decor
    const score = (capacity ? 35 : 0) + (cuisineMatch ? 25 : 0) + (decorMatch ? 10 : 0) +
      (distance <= request.radius ? 15 : Math.max(0, 15 - (distance - request.radius) * 2)) +
      (foodTotal <= budget ? 15 : Math.max(0, 15 - ((foodTotal - budget) / Math.max(budget, 1)) * 30)) + restaurant.rating
    const reasons = [
      capacity ? `Seats ${guests} guests (capacity ${restaurant.seats}).` : `Capacity is ${restaurant.seats}, below your ${guests} guests.`,
      cuisineMatch ? `${restaurant.cuisine} matches your cuisine preference.` : `Different cuisine: ${restaurant.cuisine}.`,
      distance <= request.radius ? `${distance} km away, within your ${request.radius} km radius.` : `${distance} km away, beyond your radius.`,
      foodTotal <= budget ? `Suggested menu is within budget with ${Math.round(budget - foodTotal)} left.` : `Suggested menu is ${Math.round(foodTotal - budget)} over budget.`,
      request.needsDecor ? (restaurant.decor ? 'Decoration service is supported.' : 'No decoration service listed.') : (restaurant.events ? 'Supports event hosting.' : 'Dining-focused partner.'),
    ]
    const alternatives = restaurant.menu.filter(item => (!request.vegetarian || item.veg) && item.price < 220)
      .sort((a, b) => a.price - b.price).slice(0, 2).map(item => item.name)
    return { restaurant, distance, menu: menuPlan.cart, foodTotal, score, reasons, alternatives }
  }).filter(result => result.restaurant.seats >= guests && (!request.needsDecor || result.restaurant.decor) &&
      (!request.cuisine || request.cuisine === 'Any' || result.restaurant.cuisine.toLowerCase().includes(request.cuisine.toLowerCase())))
    .sort((a, b) => b.score - a.score)
}

export function buildAssistantReply(input: string): { text: string; recommendations: RestaurantRecommendation[]; action?: { label: string; path: string } } {
  const q = input.toLowerCase()
  const money = input.match(/(?:₹|rs\.?\s*|inr\s*)([\d,]+)/i)?.[1]?.replaceAll(',', '') ||
    input.match(/budget\D{0,18}([\d,]+)/i)?.[1]?.replaceAll(',', '')
  const budget = money ? Number(money) : 3000
  const guestMatch = input.match(/(\d+)\s*(?:people|person|guests?|friends|students)/i)
  const guests = guestMatch ? Number(guestMatch[1]) : 5
  const radiusMatch = input.match(/within\s+(\d+)\s*km/i)
  const radius = radiusMatch ? Number(radiusMatch[1]) : 15
  const occasion = ['birthday', 'freshers', 'farewell', 'anniversary', 'club event']
    .find(value => q.includes(value))
  const cuisine = ['north indian', 'south indian', 'italian', 'chinese', 'mughlai', 'cafe', 'fast food']
    .find(value => q.includes(value)) || 'Any'
  const vegetarian = /\bveg(?:etarian)?\b|avoid meat/.test(q)
  const needsDecor = /decor|decoration/.test(q)
  const location = ['Dayalbagh', 'Civil Lines'].find(value => q.includes(value.toLowerCase()))
  const locationOffset = location === 'Dayalbagh' ? 1.2 : location === 'Civil Lines' ? 2.5 : 0
  const request = { guests, budget, radius, cuisine, vegetarian, needsDecor, locationOffset }
  const recommendations = getRestaurantRecommendations(request).slice(0, 3)

  if (/split|bill|owe|payment/.test(q)) {
    return { text: 'Open Split Bill to divide an expense equally, by custom amounts, assigned menu items or percentages. Payment reminders and confirmations are simulated only.', recommendations: [], action: { label: 'Open Split Bill', path: '/split' } }
  }
  if (/weekly|meal plan|campus buddy|breakfast|lunch|dinner/.test(q) && !/restaurant|birthday/.test(q)) {
    return { text: 'Campus Buddy lets you set a weekly budget, schedule meals across Monday–Sunday, apply simulated student offers, and edit, skip or cancel before each restaurant’s cutoff. Open Campus Buddy to build the plan.', recommendations: [], action: { label: 'Open Campus Buddy', path: '/buddy' } }
  }
  if (/cheaper|cheap|budget-friendly|lower cost|less expensive/.test(q)) {
    const affordable = getRestaurantRecommendations({ ...request, budget: Math.max(600, Math.round(budget * 0.75)) })
      .sort((a, b) => a.foodTotal - b.foodTotal).slice(0, 3)
    return { text: `I’ve compared lower-cost menus from the mock restaurant catalogue for ${guests} guests${vegetarian ? ' with vegetarian dishes only' : ''}. Dish names and prices come from the listed menus; these are prototype estimates.`, recommendations: affordable, action: { label: 'Open celebrations', path: '/celebrations' } }
  }
  if (!recommendations.length) {
    return { text: `I couldn’t find a partner matching all those filters. Try increasing the budget or distance, reducing guests, or changing cuisine. The catalogue has ${restaurants.length} mock restaurants.`, recommendations: [] }
  }
  return {
    text: `For ${guests} guests${occasion ? ` planning a ${occasion}` : ''}${cuisine !== 'Any' ? ` who prefer ${cuisine}` : ''}${vegetarian ? ' with vegetarian dishes' : ''} and a ₹${budget.toLocaleString('en-IN')} budget, here are the best matches from the structured demo catalogue. Recommendations use menu prices, serving sizes, distance and capacity—not generated prices.`,
    recommendations,
    action: { label: 'Open celebrations', path: '/celebrations' },
  }
}
