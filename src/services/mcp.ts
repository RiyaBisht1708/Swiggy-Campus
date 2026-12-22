export type McpServer = 'food' | 'dineout'

export interface McpStatus {
  mode: 'demo' | 'authenticated'
  foodAuthenticated: boolean
  dineoutAuthenticated: boolean
  error?: string
}

export type McpToolResponse =
  | { mode: 'live'; result: unknown }
  | { mode: 'demo'; needsAuth?: boolean; error?: string }

export interface McpCoordinates {
  latitude: number
  longitude: number
}

export type DineoutAddressResolution =
  | { mode: 'resolved'; coordinates: McpCoordinates }
  | { mode: 'error'; needsFoodAuth?: boolean; error: string }

export interface FoodAddress {
  id: string
  addressLine: string
  addressCategory?: string
  addressTag?: string
}

export interface FoodAddressPage {
  addresses: FoodAddress[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
    hasMore: boolean
  }
}

export interface FoodRestaurant {
  id?: string
  name: string
  cuisines: string[]
  avgRating?: number
  costForTwo?: string
  areaName?: string
  distanceKm?: number
  deliveryTimeMinutes?: number
  imageUrl?: string
  availabilityStatus?: string
}

export interface FoodMenuItem {
  id: string
  name: string
  description?: string
  price?: number
  inStock?: number
  isVeg?: boolean
  imageUrl?: string
}

export interface FoodMenuCategory {
  title: string
  items?: FoodMenuItem[]
  subcategories?: FoodMenuCategory[]
}

export interface FoodMenu {
  restaurant?: { id: string; name: string }
  categories: FoodMenuCategory[]
}

export interface DineoutRestaurant {
  id: string
  name: string
  cuisine: string[]
  locality: string
  area: string
  rating: { value: string; count: number }
  costForTwo: string
  imageUrl?: string
  distance?: string
  highlights?: string[]
  offers?: Array<{ offerTitle: string; offerDescription?: string }>
}

export interface DineoutRestaurantDetails {
  restaurant: {
    id: string
    name: string
    cuisines: string[]
    locality: string
    area: string
    address: string
    avgRating: number
    costForTwo: string
    imageUrl?: string
    description?: string
    timings: string
    deals: Array<{ id: string | number; title: string; description: string }>
  }
  amenities: string[]
  menuImages: Array<{ imageUrl: string; label?: string }>
}

type RecordValue = Record<string, unknown>

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) {
    throw new Error(`Swiggy returned an invalid ${field} list`)
  }
  return value
}

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new Error(`Swiggy returned an invalid ${field}`)
  return value
}

function optionalNumber(value: unknown, field: string): number | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Swiggy returned an invalid ${field}`)
  }
  return value
}

export function parseFoodRestaurants(value: unknown): FoodRestaurant[] {
  if (!isRecord(value) || !Array.isArray(value.restaurants)) {
    throw new Error('Swiggy returned an invalid restaurant search response')
  }
  return value.restaurants.map((restaurant, index) => {
    if (!isRecord(restaurant) || typeof restaurant.name !== 'string') {
      throw new Error(`Swiggy returned an invalid restaurant at position ${index + 1}`)
    }
    const id = optionalString(restaurant.id, 'restaurant ID')
    return {
      ...(id ? { id } : {}),
      name: restaurant.name,
      cuisines: stringArray(restaurant.cuisines, 'cuisines'),
      avgRating: optionalNumber(restaurant.avgRating, 'restaurant rating'),
      costForTwo: optionalString(restaurant.costForTwo, 'restaurant price'),
      areaName: optionalString(restaurant.areaName, 'restaurant area'),
      distanceKm: optionalNumber(restaurant.distanceKm, 'restaurant distance'),
      deliveryTimeMinutes: optionalNumber(restaurant.deliveryTimeMinutes, 'delivery time'),
      imageUrl: optionalString(restaurant.imageUrl, 'restaurant image URL'),
      availabilityStatus: optionalString(restaurant.availabilityStatus, 'availability status'),
    }
  })
}

function parseMenuItem(value: unknown): FoodMenuItem {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string') {
    throw new Error('Swiggy returned an invalid menu item')
  }
  if (value.isVeg !== undefined && typeof value.isVeg !== 'boolean') {
    throw new Error('Swiggy returned an invalid menu dietary flag')
  }
  return {
    id: value.id,
    name: value.name,
    description: optionalString(value.description, 'menu description'),
    price: optionalNumber(value.price, 'menu item price'),
    inStock: optionalNumber(value.inStock, 'menu item stock'),
    isVeg: value.isVeg,
    imageUrl: optionalString(value.imageUrl, 'menu item image URL'),
  }
}

function parseMenuCategory(value: unknown): FoodMenuCategory {
  if (!isRecord(value) || typeof value.title !== 'string') {
    throw new Error('Swiggy returned an invalid menu category')
  }
  const category: FoodMenuCategory = { title: value.title }
  if (value.items !== undefined) {
    if (!Array.isArray(value.items)) throw new Error('Swiggy returned an invalid menu item list')
    category.items = value.items.map(parseMenuItem)
  }
  if (value.subcategories !== undefined) {
    if (!Array.isArray(value.subcategories)) throw new Error('Swiggy returned invalid nested menu categories')
    category.subcategories = value.subcategories.map(parseMenuCategory)
  }
  return category
}

export function parseFoodMenu(value: unknown): FoodMenu {
  if (!isRecord(value) || !Array.isArray(value.categories)) {
    throw new Error('Swiggy returned an invalid restaurant menu response')
  }
  let restaurant: FoodMenu['restaurant']
  if (value.restaurant !== undefined) {
    if (
      !isRecord(value.restaurant) ||
      typeof value.restaurant.id !== 'string' ||
      typeof value.restaurant.name !== 'string'
    ) {
      throw new Error('Swiggy returned invalid restaurant details with the menu')
    }
    restaurant = { id: value.restaurant.id, name: value.restaurant.name }
  }
  return { restaurant, categories: value.categories.map(parseMenuCategory) }
}

export function parseFoodAddresses(value: unknown): FoodAddressPage {
  if (!isRecord(value) || !Array.isArray(value.addresses) || !isRecord(value.pagination) || !isRecord(value.resolution)) {
    throw new Error('Swiggy returned an invalid saved-address response')
  }

  const addresses = value.addresses.map((address, index) => {
    if (
      !isRecord(address) ||
      typeof address.id !== 'string' ||
      !address.id ||
      typeof address.addressLine !== 'string' ||
      typeof address.phoneNumber !== 'string'
    ) {
      throw new Error(`Swiggy returned an invalid saved address at position ${index + 1}`)
    }
    return {
      id: address.id,
      addressLine: address.addressLine,
      addressCategory: optionalString(address.addressCategory, 'address category'),
      addressTag: optionalString(address.addressTag, 'address tag'),
    }
  })

  const pagination = value.pagination
  if (
    !Number.isInteger(pagination.page) ||
    !Number.isInteger(pagination.pageSize) ||
    !Number.isInteger(pagination.total) ||
    !Number.isInteger(pagination.totalPages) ||
    typeof pagination.hasMore !== 'boolean'
  ) {
    throw new Error('Swiggy returned invalid saved-address pagination')
  }

  const resolution = value.resolution
  const resolutionSources = [
    'explicit_user_address',
    'user_selected_address',
    'ranked_saved_address',
    'requested_address_not_found',
    'no_saved_address',
  ]
  if (
    typeof resolution.resolutionSource !== 'string' ||
    !resolutionSources.includes(resolution.resolutionSource) ||
    typeof resolution.needsUserClarification !== 'boolean' ||
    !Array.isArray(resolution.candidateAddressIds) ||
    resolution.candidateAddressIds.some(id => typeof id !== 'string')
  ) {
    throw new Error('Swiggy returned invalid saved-address resolution data')
  }
  optionalString(resolution.defaultAddressId, 'default address ID')
  optionalNumber(resolution.scoreUsed, 'address resolution score')

  return {
    addresses,
    pagination: {
      page: pagination.page as number,
      pageSize: pagination.pageSize as number,
      total: pagination.total as number,
      totalPages: pagination.totalPages as number,
      hasMore: pagination.hasMore,
    },
  }
}

export function selectFoodAddress(addresses: FoodAddress[], selectedAddressId: string): FoodAddress | undefined {
  return addresses.find(address => address.id === selectedAddressId)
}

export function buildFoodRestaurantSearchArguments(query: string, addressId: string) {
  if (!query.trim()) throw new Error('Enter a restaurant or cuisine search')
  if (!addressId.trim()) throw new Error('Select a saved delivery address before searching')
  return { query: query.trim(), addressId }
}

export function buildDineoutSearchArguments(query: string, coordinates: McpCoordinates) {
  if (!query.trim()) throw new Error('Enter a restaurant or cuisine search')
  if (
    !Number.isFinite(coordinates.latitude) ||
    Math.abs(coordinates.latitude) > 90 ||
    !Number.isFinite(coordinates.longitude) ||
    Math.abs(coordinates.longitude) > 180
  ) {
    throw new Error('Choose a valid location before searching Dineout')
  }
  return {
    query: query.trim(),
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
  }
}

export async function resolveDineoutSavedAddress(addressId: string): Promise<DineoutAddressResolution> {
  if (!addressId.trim()) {
    return { mode: 'error', error: 'Select a saved address before resolving its location.' }
  }
  const response = await fetch('/api/mcp/dineout/geocode', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ addressId }),
  })
  const value: unknown = await response.json()
  if (!isRecord(value)) throw new Error('Address location endpoint returned an invalid response')
  if (
    response.ok &&
    value.mode === 'resolved' &&
    typeof value.latitude === 'number' &&
    Number.isFinite(value.latitude) &&
    Math.abs(value.latitude) <= 90 &&
    typeof value.longitude === 'number' &&
    Number.isFinite(value.longitude) &&
    Math.abs(value.longitude) <= 180
  ) {
    return {
      mode: 'resolved',
      coordinates: { latitude: value.latitude, longitude: value.longitude },
    }
  }
  return {
    mode: 'error',
    needsFoodAuth: value.needsFoodAuth === true,
    error: typeof value.error === 'string' ? value.error : `Address location endpoint returned HTTP ${response.status}`,
  }
}

export function parseDineoutRestaurants(value: unknown): DineoutRestaurant[] {
  if (!isRecord(value) || !Array.isArray(value.restaurants)) {
    throw new Error('Swiggy returned an invalid Dineout search response')
  }
  return value.restaurants.map((restaurant, index) => {
    if (
      !isRecord(restaurant) ||
      typeof restaurant.id !== 'string' ||
      typeof restaurant.name !== 'string' ||
      typeof restaurant.locality !== 'string' ||
      typeof restaurant.area !== 'string' ||
      typeof restaurant.costForTwo !== 'string' ||
      !isRecord(restaurant.rating) ||
      typeof restaurant.rating.value !== 'string' ||
      typeof restaurant.rating.count !== 'number'
    ) {
      throw new Error(`Swiggy returned an invalid Dineout restaurant at position ${index + 1}`)
    }
    const offers = restaurant.offers
    if (offers !== undefined && !Array.isArray(offers)) {
      throw new Error('Swiggy returned an invalid Dineout offer list')
    }
    return {
      id: restaurant.id,
      name: restaurant.name,
      cuisine: stringArray(restaurant.cuisine, 'Dineout cuisine'),
      locality: restaurant.locality,
      area: restaurant.area,
      rating: { value: restaurant.rating.value, count: restaurant.rating.count },
      costForTwo: restaurant.costForTwo,
      imageUrl: optionalString(restaurant.imageUrl, 'Dineout image URL'),
      distance: optionalString(restaurant.distance, 'Dineout distance'),
      highlights: restaurant.highlights === undefined ? undefined : stringArray(restaurant.highlights, 'Dineout highlights'),
      offers: offers?.map(offer => {
        if (!isRecord(offer) || typeof offer.offerTitle !== 'string') {
          throw new Error('Swiggy returned an invalid Dineout offer')
        }
        return {
          offerTitle: offer.offerTitle,
          offerDescription: optionalString(offer.offerDescription, 'Dineout offer description'),
        }
      }),
    }
  })
}

export function parseDineoutDetails(value: unknown): DineoutRestaurantDetails {
  if (!isRecord(value) || !isRecord(value.data) || !isRecord(value.data.restaurant)) {
    throw new Error('Swiggy returned invalid Dineout restaurant details')
  }
  const restaurant = value.data.restaurant
  if (
    typeof restaurant.id !== 'string' ||
    typeof restaurant.name !== 'string' ||
    typeof restaurant.locality !== 'string' ||
    typeof restaurant.area !== 'string' ||
    typeof restaurant.address !== 'string' ||
    typeof restaurant.avgRating !== 'number' ||
    typeof restaurant.costForTwo !== 'string' ||
    typeof restaurant.timings !== 'string' ||
    !Array.isArray(restaurant.deals)
  ) {
    throw new Error('Swiggy returned invalid Dineout restaurant details')
  }
  const deals = restaurant.deals.map(deal => {
    if (
      !isRecord(deal) ||
      (typeof deal.id !== 'string' && typeof deal.id !== 'number') ||
      typeof deal.title !== 'string' ||
      typeof deal.description !== 'string'
    ) {
      throw new Error('Swiggy returned an invalid Dineout deal')
    }
    return { id: deal.id, title: deal.title, description: deal.description }
  })
  if (!Array.isArray(value.data.amenities) || value.data.amenities.some(item => typeof item !== 'string')) {
    throw new Error('Swiggy returned an invalid Dineout amenities list')
  }
  if (!Array.isArray(value.data.menuImages)) throw new Error('Swiggy returned an invalid Dineout menu image list')
  const menuImages = value.data.menuImages.map(image => {
    if (!isRecord(image) || typeof image.imageUrl !== 'string') {
      throw new Error('Swiggy returned an invalid Dineout menu image')
    }
    return { imageUrl: image.imageUrl, label: optionalString(image.label, 'Dineout menu image label') }
  })
  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      cuisines: stringArray(restaurant.cuisines, 'restaurant cuisines'),
      locality: restaurant.locality,
      area: restaurant.area,
      address: restaurant.address,
      avgRating: restaurant.avgRating,
      costForTwo: restaurant.costForTwo,
      imageUrl: optionalString(restaurant.imageUrl, 'Dineout image URL'),
      description: optionalString(restaurant.description, 'Dineout description'),
      timings: restaurant.timings,
      deals,
    },
    amenities: value.data.amenities,
    menuImages,
  }
}

export async function getMcpStatus(): Promise<McpStatus> {
  try {
    const response = await fetch('/api/mcp/status')
    if (!response.ok) throw new Error(`MCP status endpoint returned HTTP ${response.status}`)
    const value: unknown = await response.json()
    if (
      !isRecord(value) ||
      typeof value.foodAuthenticated !== 'boolean' ||
      typeof value.dineoutAuthenticated !== 'boolean'
    ) {
      throw new Error('MCP status endpoint returned an invalid response')
    }
    return {
      mode: value.mode === 'authenticated' ? 'authenticated' : 'demo',
      foodAuthenticated: value.foodAuthenticated,
      dineoutAuthenticated: value.dineoutAuthenticated,
    }
  } catch (error) {
    return {
      mode: 'demo',
      foodAuthenticated: false,
      dineoutAuthenticated: false,
      error: error instanceof Error ? error.message : 'MCP status endpoint is unavailable',
    }
  }
}

export function getMcpAuthorizationUrl(server: McpServer, returnTo: string, reauthorize = false): string {
  const params = new URLSearchParams({ returnTo })
  if (reauthorize) params.set('reauthorize', '1')
  return `/api/mcp/oauth/start/${server}?${params.toString()}`
}

export function takeMcpOAuthNotice(): string {
  const url = new URL(window.location.href)
  const status = url.searchParams.get('mcp')
  if (!status || !['error', 'denied'].includes(status)) return ''
  url.searchParams.delete('mcp')
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  return status === 'denied'
    ? 'Swiggy authorization was not completed. You can try connecting again.'
    : 'Swiggy authorization failed. Check access and network settings, then try again.'
}

export function getCurrentCoordinates(): Promise<McpCoordinates> {
  if (!navigator.geolocation) return Promise.reject(new Error('This browser does not support location access'))
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      position => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }),
      error => reject(new Error(error.message || 'Location permission was not granted')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    )
  })
}

export async function callMcpTool(
  server: McpServer,
  tool: string,
  args: Record<string, unknown>
): Promise<McpToolResponse> {
  const response = await fetch('/api/mcp/tools/call', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ server, tool, arguments: args }),
  })
  const value: unknown = await response.json()
  if (!isRecord(value)) throw new Error('MCP API returned an invalid response')
  if (response.ok && value.mode === 'live' && 'result' in value) {
    return { mode: 'live', result: value.result }
  }
  return {
    mode: 'demo',
    needsAuth: value.needsAuth === true,
    error: typeof value.error === 'string' ? value.error : `MCP API returned HTTP ${response.status}`,
  }
}
