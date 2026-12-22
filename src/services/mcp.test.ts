// Runtime validation coverage for Swiggy MCP response validation and live/demo boundaries.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildDineoutSearchArguments,
  buildFoodRestaurantSearchArguments,
  callMcpTool,
  parseDineoutDetails,
  parseDineoutRestaurants,
  parseFoodAddresses,
  parseFoodMenu,
  parseFoodRestaurants,
  resolveDineoutSavedAddress,
  selectFoodAddress,
} from './mcp'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Swiggy MCP response validation', () => {
  it('parses saved addresses using the documented id field without retaining phone numbers', () => {
    const page = parseFoodAddresses({
      addresses: [{
        id: 'address-fixture-1',
        addressLine: 'Test-only address',
        phoneNumber: 'test-only',
        addressCategory: 'Home',
      }],
      pagination: { page: 1, pageSize: 10, total: 1, totalPages: 1, hasMore: false },
      resolution: {
        resolutionSource: 'ranked_saved_address',
        needsUserClarification: true,
        candidateAddressIds: ['address-fixture-1'],
        defaultAddressId: 'address-fixture-1',
      },
    })

    expect(page.addresses).toEqual([{
      id: 'address-fixture-1',
      addressLine: 'Test-only address',
      addressCategory: 'Home',
      addressTag: undefined,
    }])
    expect(page.addresses[0]).not.toHaveProperty('phoneNumber')
    expect(selectFoodAddress(page.addresses, 'address-fixture-1')).toEqual(page.addresses[0])
    expect(selectFoodAddress(page.addresses, 'not-returned-by-swiggy')).toBeUndefined()
    expect(selectFoodAddress(page.addresses, '')).toBeUndefined()

    const emptyPage = parseFoodAddresses({
      addresses: [],
      pagination: { page: 1, pageSize: 10, total: 0, totalPages: 0, hasMore: false },
      resolution: {
        resolutionSource: 'no_saved_address',
        needsUserClarification: true,
        candidateAddressIds: [],
      },
    })
    expect(emptyPage.addresses).toEqual([])
    expect(emptyPage.pagination.total).toBe(0)
  })

  it('builds the live search request with the explicitly selected addressId', async () => {
    const args = buildFoodRestaurantSearchArguments(' pizza ', 'address-fixture-1')
    expect(args).toEqual({ query: 'pizza', addressId: 'address-fixture-1' })
    expect(() => buildFoodRestaurantSearchArguments('pizza', '')).toThrow('Select a saved delivery address')

    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ mode: 'live', result: { restaurants: [] } }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    ))
    vi.stubGlobal('fetch', fetchMock)
    await callMcpTool('food', 'search_restaurants', args)

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      server: 'food',
      tool: 'search_restaurants',
      arguments: { query: 'pizza', addressId: 'address-fixture-1' },
    })
  })

  it('maps documented Food restaurant fields without fabricating missing values', () => {
    expect(parseFoodRestaurants({
      restaurants: [{
        id: 'rest-1',
        name: 'Test Kitchen',
        cuisines: ['South Indian'],
        avgRating: 4.4,
        availabilityStatus: 'OPEN',
      }],
    })).toEqual([{
      id: 'rest-1',
      name: 'Test Kitchen',
      cuisines: ['South Indian'],
      avgRating: 4.4,
      costForTwo: undefined,
      areaName: undefined,
      distanceKm: undefined,
      deliveryTimeMinutes: undefined,
      imageUrl: undefined,
      availabilityStatus: 'OPEN',
    }])
  })

  it('rejects Food results missing required restaurant data', () => {
    expect(() => parseFoodRestaurants({ restaurants: [{ id: 'rest-1' }] }))
      .toThrow('Swiggy returned an invalid restaurant at position 1')
  })

  it('maps nested Food menu categories and validates item identifiers', () => {
    const menu = parseFoodMenu({
      restaurant: { id: 'rest-1', name: 'Test Kitchen' },
      categories: [{
        title: 'Meals',
        subcategories: [{
          title: 'Rice',
          items: [{ id: 'dish-1', name: 'Lemon Rice', price: 120, isVeg: true }],
        }],
      }],
    })
    expect(menu.categories[0].subcategories?.[0].items?.[0]).toEqual({
      id: 'dish-1',
      name: 'Lemon Rice',
      description: undefined,
      price: 120,
      inStock: undefined,
      isVeg: true,
      imageUrl: undefined,
    })
    expect(() => parseFoodMenu({ categories: [{ title: 'Meals', items: [{ name: 'Missing ID' }] }] }))
      .toThrow('Swiggy returned an invalid menu item')
  })

  it('maps documented Dineout search and details response shapes', () => {
    const restaurants = parseDineoutRestaurants({
      restaurants: [{
        id: 'dine-1',
        name: 'Test Café',
        cuisine: ['Cafe'],
        locality: 'Central',
        area: 'Market',
        rating: { value: '4.2', count: 30 },
        costForTwo: '₹800',
      }],
    })
    const details = parseDineoutDetails({
      data: {
        restaurant: {
          id: 'dine-1',
          name: 'Test Café',
          cuisines: ['Cafe'],
          locality: 'Central',
          area: 'Market',
          address: 'Test address',
          avgRating: 4.2,
          costForTwo: '₹800',
          timings: '12 PM–10 PM',
          deals: [],
        },
        amenities: ['Outdoor seating'],
        menuImages: [],
      },
    })
    expect(restaurants[0].id).toBe('dine-1')
    expect(details.restaurant.name).toBe('Test Café')
    expect(details.amenities).toEqual(['Outdoor seating'])
  })
})

describe('MCP live/demo API boundary', () => {
  it('sends only the explicitly selected saved-address ID for server-side resolution', async () => {
    const selectedAddress = selectFoodAddress([
      { id: 'address-fixture-1', addressLine: 'Test-only address' },
      { id: 'address-fixture-2', addressLine: 'Another test-only address' },
    ], 'address-fixture-2')
    expect(selectedAddress?.addressLine).toBe('Another test-only address')
    if (!selectedAddress) throw new Error('Test address was not selectable')

    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ mode: 'resolved', latitude: 30.3165, longitude: 78.0322 }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    ))
    vi.stubGlobal('fetch', fetchMock)

    await expect(resolveDineoutSavedAddress(selectedAddress.id)).resolves.toEqual({
      mode: 'resolved',
      coordinates: { latitude: 30.3165, longitude: 78.0322 },
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/mcp/dineout/geocode', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ addressId: 'address-fixture-2' }),
    }))
  })

  it('surfaces geocoding errors and Food reauthentication requirements', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({
        mode: 'error',
        needsFoodAuth: true,
        error: 'Connect Swiggy Food to resolve a saved delivery address.',
      }),
      { status: 401, headers: { 'content-type': 'application/json' } }
    )))

    await expect(resolveDineoutSavedAddress('address-fixture-1')).resolves.toEqual({
      mode: 'error',
      needsFoodAuth: true,
      error: 'Connect Swiggy Food to resolve a saved delivery address.',
    })
    await expect(resolveDineoutSavedAddress('')).resolves.toEqual({
      mode: 'error',
      error: 'Select a saved address before resolving its location.',
    })
  })

  it('forwards validated coordinates using the Dineout search schema', async () => {
    const args = buildDineoutSearchArguments(' Italian ', { latitude: 30.3165, longitude: 78.0322 })
    expect(args).toEqual({ query: 'Italian', latitude: 30.3165, longitude: 78.0322 })
    expect(() => buildDineoutSearchArguments('Italian', { latitude: 95, longitude: 78 }))
      .toThrow('Choose a valid location')

    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ mode: 'live', result: { restaurants: [] } }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    ))
    vi.stubGlobal('fetch', fetchMock)
    await callMcpTool('dineout', 'search_restaurants_dineout', args)

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      server: 'dineout',
      tool: 'search_restaurants_dineout',
      arguments: { query: 'Italian', latitude: 30.3165, longitude: 78.0322 },
    })
  })

  it('returns live data only when the backend reports a successful live tool call', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ mode: 'live', result: { restaurants: [] } }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    ))
    vi.stubGlobal('fetch', fetchMock)

    await expect(callMcpTool('food', 'search_restaurants', { query: 'dosa' }))
      .resolves.toEqual({ mode: 'live', result: { restaurants: [] } })
    expect(fetchMock).toHaveBeenCalledWith('/api/mcp/tools/call', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        server: 'food',
        tool: 'search_restaurants',
        arguments: { query: 'dosa' },
      }),
    }))
  })

  it('keeps auth-required responses in demo mode', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ mode: 'demo', needsAuth: true, error: 'Connect Swiggy Food' }),
      { status: 401, headers: { 'content-type': 'application/json' } }
    )))

    await expect(callMcpTool('food', 'search_restaurants', { query: 'dosa' }))
      .resolves.toEqual({ mode: 'demo', needsAuth: true, error: 'Connect Swiggy Food' })
  })
})
