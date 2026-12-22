import { useEffect, useState, type FormEvent } from 'react'
import { MapPin, Search, Utensils } from 'lucide-react'
import {
  buildFoodRestaurantSearchArguments,
  callMcpTool,
  getMcpStatus,
  parseFoodAddresses,
  parseFoodMenu,
  parseFoodRestaurants,
  selectFoodAddress,
  takeMcpOAuthNotice,
  type FoodAddress,
  type FoodMenu,
  type FoodRestaurant,
  type McpStatus,
} from '../services/mcp'
import McpConnectionPanel from './McpConnectionPanel'

const DEMO_STATUS: McpStatus = {
  mode: 'demo',
  foodAuthenticated: false,
  dineoutAuthenticated: false,
}

function allMenuItems(menu: FoodMenu) {
  return menu.categories.flatMap(category => [
    ...(category.items || []).map(item => ({ category: category.title, item })),
    ...(category.subcategories || []).flatMap(subcategory =>
      (subcategory.items || []).map(item => ({ category: `${category.title} · ${subcategory.title}`, item }))
    ),
  ])
}

export default function FoodMcpDiscovery() {
  const [status, setStatus] = useState<McpStatus>(DEMO_STATUS)
  const [query, setQuery] = useState('')
  const [addresses, setAddresses] = useState<FoodAddress[]>([])
  const [addressesLoaded, setAddressesLoaded] = useState(false)
  const [addressPage, setAddressPage] = useState(0)
  const [addressTotal, setAddressTotal] = useState<number | null>(null)
  const [addressesHaveMore, setAddressesHaveMore] = useState(false)
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const [restaurants, setRestaurants] = useState<FoodRestaurant[]>([])
  const [selectedRestaurant, setSelectedRestaurant] = useState<FoodRestaurant | null>(null)
  const [menu, setMenu] = useState<FoodMenu | null>(null)
  const [searchSucceeded, setSearchSucceeded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const notice = takeMcpOAuthNotice()
    if (notice) setError(notice)
    getMcpStatus().then(value => {
      if (active) setStatus(value)
    })
    return () => { active = false }
  }, [])

  const handleAuthRequired = async () => {
    setAddresses([])
    setAddressesLoaded(false)
    setAddressPage(0)
    setAddressTotal(null)
    setAddressesHaveMore(false)
    setSelectedAddressId('')
    setStatus(await getMcpStatus())
  }

  const loadAddressPage = async (page: number, append = false) => {
    setLoading(true)
    setError('')
    try {
      const response = await callMcpTool('food', 'get_addresses', page === 1 ? {} : { page })
      if (response.mode !== 'live') {
        setError(response.needsAuth
          ? 'Swiggy Food authorization has expired. Reconnect before loading saved addresses.'
          : 'Unable to retrieve saved Swiggy Food addresses.')
        if (response.needsAuth) await handleAuthRequired()
        return
      }

      const result = parseFoodAddresses(response.result)
      setAddresses(current => append ? [...current, ...result.addresses] : result.addresses)
      setAddressPage(result.pagination.page)
      setAddressTotal(result.pagination.total)
      setAddressesHaveMore(result.pagination.hasMore)
      setAddressesLoaded(true)
      if (result.pagination.total === 0) {
        setError('No saved delivery addresses are available in your Swiggy Food account.')
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to retrieve saved Swiggy Food addresses.')
    } finally {
      setLoading(false)
    }
  }

  const searchRestaurants = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const searchQuery = query.trim()
    if (!searchQuery || loading) return
    if (!status.foodAuthenticated) {
      setError('Connect Swiggy Food before requesting live restaurant results.')
      return
    }

    if (!addressesLoaded) {
      await loadAddressPage(1)
      return
    }
    if (addressTotal === 0) {
      setError('No saved delivery addresses are available in your Swiggy Food account.')
      return
    }
    const selectedAddress = selectFoodAddress(addresses, selectedAddressId)
    if (!selectedAddress) {
      setError('Choose a saved delivery address before searching.')
      return
    }

    setLoading(true)
    setError('')
    setRestaurants([])
    setMenu(null)
    setSelectedRestaurant(null)
    setSearchSucceeded(false)
    try {
      const response = await callMcpTool(
        'food',
        'search_restaurants',
        buildFoodRestaurantSearchArguments(searchQuery, selectedAddress.id),
      )
      if (response.mode !== 'live') {
        setError(response.error || 'Swiggy Food did not return live results.')
        if (response.needsAuth) await handleAuthRequired()
        return
      }
      setRestaurants(parseFoodRestaurants(response.result))
      setSearchSucceeded(true)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to search Swiggy Food')
    } finally {
      setLoading(false)
    }
  }

  const viewMenu = async (restaurant: FoodRestaurant) => {
    if (!restaurant.id || loading) return
    const selectedAddress = selectFoodAddress(addresses, selectedAddressId)
    if (!selectedAddress) {
      setError('Choose a saved delivery address before loading a live menu.')
      return
    }
    setLoading(true)
    setError('')
    setMenu(null)
    setSelectedRestaurant(restaurant)
    try {
      const response = await callMcpTool('food', 'get_restaurant_menu', {
        restaurantId: restaurant.id,
        addressId: selectedAddress.id,
      })
      if (response.mode !== 'live') {
        setError(response.error || 'Swiggy Food did not return this live menu.')
        if (response.needsAuth) await handleAuthRequired()
        return
      }
      setMenu(parseFoodMenu(response.result))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load this Swiggy Food menu')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="space-y-3 rounded-3xl border border-line bg-canvas p-4 sm:p-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-brand">Live discovery</span>
          {searchSucceeded && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">Swiggy Food · live results</span>}
        </div>
        <h2 className="mt-1 text-lg font-extrabold text-ink">Find delivery restaurants</h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Search a cuisine or restaurant. Choose one of your saved delivery addresses before requesting live results.
        </p>
      </div>

      <McpConnectionPanel
        server="food"
        authenticated={status.foodAuthenticated}
        error={status.error}
      />

      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={searchRestaurants}>
        <label className="sr-only" htmlFor="food-mcp-query">Search Food restaurants</label>
        <input
          id="food-mcp-query"
          className="field min-w-0 flex-1"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="e.g. dosa, pizza, or a restaurant name"
          maxLength={150}
        />
        <button type="submit" disabled={loading || !query.trim()} className="btn-primary !min-h-[42px] !px-4 !text-sm">
          <Search size={15} className="mr-1.5 inline" />
          {loading ? 'Loading…' : 'Search live'}
        </button>
      </form>

      {addressesLoaded && (
        <fieldset className="space-y-2 rounded-2xl border border-line bg-white p-3">
          <legend className="px-1 text-sm font-extrabold text-ink">Choose a saved delivery address</legend>
          {addressTotal === 0 ? (
            <p className="text-sm text-ink-secondary">No saved delivery addresses are available in your Swiggy Food account.</p>
          ) : addresses.length === 0 ? (
            <p className="text-sm text-ink-secondary">No addresses were returned on this page.</p>
          ) : (
            <div className="space-y-2">
              {addresses.map(address => (
                <label
                  key={address.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${
                    selectedAddressId === address.id ? 'border-brand bg-brand/5' : 'border-line hover:border-brand/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="food-delivery-address"
                    value={address.id}
                    checked={selectedAddressId === address.id}
                    onChange={() => {
                      setSelectedAddressId(address.id)
                      setRestaurants([])
                      setMenu(null)
                      setSelectedRestaurant(null)
                      setSearchSucceeded(false)
                      setError('')
                    }}
                    className="mt-1 accent-brand"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-ink">
                      {address.addressCategory || address.addressTag || 'Saved address'}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-secondary">{address.addressLine}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
          {addressesHaveMore && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadAddressPage(addressPage + 1, true)}
              className="text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
            >
              {loading ? 'Loading…' : 'Load more addresses'}
            </button>
          )}
          {addresses.length > 0 && !selectedAddressId && (
            <p className="text-xs text-ink-muted">Select an address before searching. Swiggy’s suggested address is not selected automatically.</p>
          )}
        </fieldset>
      )}

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}
      {searchSucceeded && restaurants.length === 0 && (
        <p className="rounded-xl border border-line bg-white px-3 py-3 text-sm text-ink-secondary">No live Swiggy Food restaurants matched that search. Your demo meal plan below is unchanged.</p>
      )}
      {restaurants.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {restaurants.map((restaurant, index) => {
            const isOpen = restaurant.availabilityStatus === 'OPEN'
            return (
              <article key={restaurant.id || `${restaurant.name}-${index}`} className="rounded-2xl border border-line bg-white p-4 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-extrabold text-ink">{restaurant.name}</h3>
                    <p className="mt-1 text-xs text-ink-secondary">{restaurant.cuisines.join(' · ')}</p>
                  </div>
                  {restaurant.avgRating !== undefined && <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">★ {restaurant.avgRating}</span>}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-secondary">
                  {restaurant.areaName && <span>{restaurant.areaName}</span>}
                  {restaurant.distanceKm !== undefined && <span>{restaurant.distanceKm} km away</span>}
                  {restaurant.deliveryTimeMinutes !== undefined && <span>{restaurant.deliveryTimeMinutes} min</span>}
                  {restaurant.costForTwo && <span>{restaurant.costForTwo} for two</span>}
                  {restaurant.availabilityStatus && (
                    <span className={isOpen ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                      {restaurant.availabilityStatus}
                    </span>
                  )}
                </div>
                {restaurant.id && isOpen && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void viewMenu(restaurant)}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
                  >
                    <Utensils size={14} />
                    View live menu
                  </button>
                )}
                {!restaurant.id && <p className="mt-3 text-xs text-ink-muted">No restaurant ID was returned, so its menu cannot be requested.</p>}
                {restaurant.availabilityStatus && !isOpen && <p className="mt-3 text-xs text-ink-muted">This restaurant is not open for delivery now.</p>}
              </article>
            )
          })}
        </div>
      )}

      {selectedRestaurant && menu && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">Live menu</span>
              <h3 className="mt-1 font-extrabold text-ink">{menu.restaurant?.name || selectedRestaurant.name}</h3>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted"><MapPin size={12} /> Saved delivery address used</span>
          </div>
          {allMenuItems(menu).length === 0 ? (
            <p className="mt-3 text-sm text-ink-secondary">No menu items were returned for this restaurant.</p>
          ) : (
            <div className="mt-3 divide-y divide-line">
              {allMenuItems(menu).map(({ category, item }) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-sm font-bold text-ink">{item.name}</p>
                    <p className="text-xs text-ink-muted">{category}{item.description ? ` · ${item.description}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {item.isVeg !== undefined && <span className={item.isVeg ? 'text-emerald-700' : 'text-red-700'}>{item.isVeg ? 'Veg' : 'Non-veg'}</span>}
                    {item.price !== undefined && <strong className="text-ink">₹{item.price}</strong>}
                    {item.inStock === 0 && <span className="text-amber-700">Out of stock</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </section>
  )
}
