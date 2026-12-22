import { useEffect, useState, type FormEvent } from 'react'
import { MapPin, Search, Store } from 'lucide-react'
import {
  callMcpTool,
  buildDineoutSearchArguments,
  getCurrentCoordinates,
  getMcpStatus,
  parseFoodAddresses,
  parseDineoutDetails,
  parseDineoutRestaurants,
  resolveDineoutSavedAddress,
  selectFoodAddress,
  takeMcpOAuthNotice,
  type DineoutRestaurant,
  type DineoutRestaurantDetails,
  type FoodAddress,
  type McpCoordinates,
  type McpStatus,
} from '../services/mcp'
import McpConnectionPanel from './McpConnectionPanel'

const DEMO_STATUS: McpStatus = {
  mode: 'demo',
  foodAuthenticated: false,
  dineoutAuthenticated: false,
}

export default function DineoutMcpDiscovery() {
  const [status, setStatus] = useState<McpStatus>(DEMO_STATUS)
  const [query, setQuery] = useState('')
  const [locationMode, setLocationMode] = useState<'browser' | 'saved'>('browser')
  const [addresses, setAddresses] = useState<FoodAddress[]>([])
  const [addressesLoaded, setAddressesLoaded] = useState(false)
  const [addressPage, setAddressPage] = useState(0)
  const [addressesHaveMore, setAddressesHaveMore] = useState(false)
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const [resolvedAddressId, setResolvedAddressId] = useState('')
  const [coordinates, setCoordinates] = useState<McpCoordinates | null>(null)
  const [restaurants, setRestaurants] = useState<DineoutRestaurant[]>([])
  const [selectedRestaurant, setSelectedRestaurant] = useState<DineoutRestaurant | null>(null)
  const [details, setDetails] = useState<DineoutRestaurantDetails | null>(null)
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

  const selectedSavedAddress = selectFoodAddress(addresses, selectedAddressId)

  const handleFoodAuthRequired = async () => {
    setAddresses([])
    setAddressesLoaded(false)
    setAddressPage(0)
    setAddressesHaveMore(false)
    setSelectedAddressId('')
    setResolvedAddressId('')
    setCoordinates(null)
    setStatus(await getMcpStatus())
  }

  const loadSavedAddresses = async (page = 1, append = false) => {
    if (!status.foodAuthenticated) {
      setError('Connect Swiggy Food to load saved delivery addresses.')
      return
    }

    setLoading(true)
    setError('')
    try {
      const response = await callMcpTool('food', 'get_addresses', page === 1 ? {} : { page })
      if (response.mode !== 'live') {
        setError(response.needsAuth
          ? 'Swiggy Food authorization has expired. Reconnect Food to load saved addresses.'
          : 'Unable to retrieve saved Swiggy Food addresses.')
        if (response.needsAuth) await handleFoodAuthRequired()
        return
      }

      const addressPageResult = parseFoodAddresses(response.result)
      setAddresses(current => append ? [...current, ...addressPageResult.addresses] : addressPageResult.addresses)
      setAddressPage(addressPageResult.pagination.page)
      setAddressesHaveMore(addressPageResult.pagination.hasMore)
      setAddressesLoaded(true)
      if (addressPageResult.pagination.total === 0) {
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
    if (!status.dineoutAuthenticated) {
      setError('Connect Swiggy Dineout before requesting live restaurant results.')
      return
    }

    if (locationMode === 'saved' && !addressesLoaded) {
      await loadSavedAddresses()
      return
    }
    const selectedAddress = locationMode === 'saved'
      ? selectFoodAddress(addresses, selectedAddressId)
      : undefined
    if (locationMode === 'saved' && !selectedAddress) {
      setError(addressesLoaded && addresses.length === 0
        ? 'No saved delivery addresses are available. Use browser location or add an address in Swiggy Food.'
        : 'Select a saved delivery address before searching.')
      return
    }

    setLoading(true)
    setError('')
    setRestaurants([])
    setDetails(null)
    setSelectedRestaurant(null)
    setSearchSucceeded(false)
    try {
      let location: McpCoordinates
      if (locationMode === 'saved' && selectedAddress) {
        if (coordinates && resolvedAddressId === selectedAddress.id) {
          location = coordinates
        } else {
          const resolution = await resolveDineoutSavedAddress(selectedAddress.id)
          if (resolution.mode !== 'resolved') {
            setError(resolution.error)
            if (resolution.needsFoodAuth) await handleFoodAuthRequired()
            return
          }
          location = resolution.coordinates
          setResolvedAddressId(selectedAddress.id)
        }
      } else {
        location = coordinates || await getCurrentCoordinates()
        setResolvedAddressId('')
      }
      setCoordinates(location)
      const response = await callMcpTool(
        'dineout',
        'search_restaurants_dineout',
        buildDineoutSearchArguments(searchQuery, location),
      )
      if (response.mode !== 'live') {
        setError(response.error || 'Swiggy Dineout did not return live results.')
        if (response.needsAuth) setStatus(await getMcpStatus())
        return
      }
      setRestaurants(parseDineoutRestaurants(response.result))
      setSearchSucceeded(true)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to search Swiggy Dineout')
    } finally {
      setLoading(false)
    }
  }

  const viewDetails = async (restaurant: DineoutRestaurant) => {
    if (!coordinates || loading) return
    setLoading(true)
    setError('')
    setSelectedRestaurant(restaurant)
    setDetails(null)
    try {
      const response = await callMcpTool('dineout', 'get_restaurant_details', {
        restaurantId: restaurant.id,
        ...coordinates,
      })
      if (response.mode !== 'live') {
        setError(response.error || 'Swiggy Dineout did not return these live details.')
        if (response.needsAuth) setStatus(await getMcpStatus())
        return
      }
      setDetails(parseDineoutDetails(response.result))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load live restaurant details')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="space-y-3 rounded-3xl border border-line bg-canvas p-4 sm:p-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-brand">Live discovery</span>
          {searchSucceeded && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">Swiggy Dineout · live results</span>}
        </div>
        <h2 className="mt-1 text-lg font-extrabold text-ink">Explore restaurants for an outing</h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Search one restaurant, cuisine, category, or vibe using browser location or a saved Swiggy delivery address.
        </p>
      </div>

      <McpConnectionPanel
        server="dineout"
        authenticated={status.dineoutAuthenticated}
        error={status.error}
      />

      <fieldset className="space-y-2 rounded-2xl border border-line bg-white p-3">
        <legend className="px-1 text-sm font-extrabold text-ink">Search location</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <label className="inline-flex items-center gap-2 text-sm text-ink">
            <input
              type="radio"
              name="dineout-location-mode"
              value="browser"
              disabled={loading}
              checked={locationMode === 'browser'}
              onChange={() => {
                setLocationMode('browser')
                setCoordinates(null)
                setResolvedAddressId('')
                setRestaurants([])
                setDetails(null)
                setSelectedRestaurant(null)
                setSearchSucceeded(false)
                setError('')
              }}
              className="accent-brand"
            />
            Use browser location
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-ink">
            <input
              type="radio"
              name="dineout-location-mode"
              value="saved"
              disabled={loading}
              checked={locationMode === 'saved'}
              onChange={() => {
                setLocationMode('saved')
                setCoordinates(null)
                setResolvedAddressId('')
                setRestaurants([])
                setDetails(null)
                setSelectedRestaurant(null)
                setSearchSucceeded(false)
                setError('')
                if (!addressesLoaded) void loadSavedAddresses()
              }}
              className="accent-brand"
            />
            Use a saved Swiggy address
          </label>
        </div>
        {locationMode === 'browser' ? (
          <p className="text-xs text-ink-muted">
            {coordinates ? 'Selected location: browser location.' : 'Your browser location is requested only when you search.'}
          </p>
        ) : (
          <>
            {!status.foodAuthenticated && (
              <div className="pt-1">
                <p className="mb-2 text-xs text-ink-secondary">Connect Swiggy Food to retrieve your saved delivery addresses.</p>
                <McpConnectionPanel
                  server="food"
                  authenticated={status.foodAuthenticated}
                  error={status.error}
                />
              </div>
            )}
            {addressesLoaded && addresses.length > 0 && (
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
                      name="dineout-saved-address"
                      value={address.id}
                      disabled={loading}
                      checked={selectedAddressId === address.id}
                      onChange={() => {
                        setSelectedAddressId(address.id)
                        setCoordinates(null)
                        setResolvedAddressId('')
                        setRestaurants([])
                        setDetails(null)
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
            {addressesLoaded && addresses.length === 0 && (
              <p className="text-xs text-ink-secondary">
                No saved delivery addresses are available. Use browser location or add an address in Swiggy Food.
              </p>
            )}
            {addressesLoaded && addresses.length > 0 && (
              <p className="text-xs text-ink-muted">
                When you search, the selected address line is sent to Google Maps Geocoding. Phone numbers and Swiggy address IDs are not sent to Google.
              </p>
            )}
            {addressesHaveMore && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadSavedAddresses(addressPage + 1, true)}
                className="text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
              >
                {loading ? 'Loading…' : 'Load more addresses'}
              </button>
            )}
            {selectedSavedAddress && (
              <p className="text-xs font-semibold text-emerald-800">
                Selected location: {selectedSavedAddress.addressCategory || selectedSavedAddress.addressTag || 'Saved address'}
              </p>
            )}
          </>
        )}
      </fieldset>

      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={searchRestaurants}>
        <label className="sr-only" htmlFor="dineout-mcp-query">Search Dineout restaurants</label>
        <input
          id="dineout-mcp-query"
          className="field min-w-0 flex-1"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="e.g. Italian, rooftop, or a restaurant name"
          maxLength={150}
        />
        <button type="submit" disabled={loading || !query.trim()} className="btn-primary !min-h-[42px] !px-4 !text-sm">
          <Search size={15} className="mr-1.5 inline" />
          {loading ? 'Searching…' : 'Search live'}
        </button>
      </form>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}
      {searchSucceeded && restaurants.length === 0 && (
        <p className="rounded-xl border border-line bg-white px-3 py-3 text-sm text-ink-secondary">No live Dineout restaurants matched that search. The demo café catalogue below is unchanged.</p>
      )}
      {restaurants.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {restaurants.map(restaurant => (
            <article key={restaurant.id} className="rounded-2xl border border-line bg-white p-4 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-ink">{restaurant.name}</h3>
                  <p className="mt-1 text-xs text-ink-secondary">{restaurant.cuisine.join(' · ')}</p>
                </div>
                <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">★ {restaurant.rating.value}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-secondary">
                <span>{restaurant.locality}{restaurant.area ? ` · ${restaurant.area}` : ''}</span>
                {restaurant.distance && <span>{restaurant.distance} away</span>}
                <span>{restaurant.costForTwo} for two</span>
                <span>{restaurant.rating.count} ratings</span>
              </div>
              {restaurant.highlights && restaurant.highlights.length > 0 && (
                <p className="mt-2 text-xs text-ink-secondary">{restaurant.highlights.join(' · ')}</p>
              )}
              {restaurant.offers && restaurant.offers.length > 0 && (
                <p className="mt-2 text-xs font-semibold text-brand-dark">{restaurant.offers.map(offer => offer.offerTitle).join(' · ')}</p>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={() => void viewDetails(restaurant)}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
              >
                <Store size={14} />
                {selectedRestaurant?.id === restaurant.id && loading ? 'Loading details…' : 'View live details'}
              </button>
            </article>
          ))}
        </div>
      )}

      {selectedRestaurant && details && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">Live Dineout details</span>
              <h3 className="mt-1 font-extrabold text-ink">{details.restaurant.name}</h3>
            </div>
            {coordinates && <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted"><MapPin size={12} /> Location used for this request</span>}
          </div>
          <p className="mt-2 text-sm text-ink-secondary">{details.restaurant.address}</p>
          <p className="mt-1 text-xs text-ink-secondary">
            {details.restaurant.cuisines.join(' · ')} · {details.restaurant.locality}, {details.restaurant.area}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            ★ {details.restaurant.avgRating} · {details.restaurant.costForTwo} for two · {details.restaurant.timings}
          </p>
          {details.restaurant.description && <p className="mt-3 text-sm text-ink-secondary">{details.restaurant.description}</p>}
          {details.amenities.length > 0 && <p className="mt-3 text-xs text-ink-secondary"><strong>Amenities:</strong> {details.amenities.join(' · ')}</p>}
          {details.restaurant.deals.length > 0 && (
            <div className="mt-3">
              <strong className="text-xs text-ink">Returned deals</strong>
              <ul className="mt-1 space-y-1 text-xs text-ink-secondary">
                {details.restaurant.deals.map(deal => <li key={deal.id}><b>{deal.title}:</b> {deal.description}</li>)}
              </ul>
            </div>
          )}
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Discovery only. No availability check or table reservation was requested.
          </p>
        </section>
      )}
    </section>
  )
}
