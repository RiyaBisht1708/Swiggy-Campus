import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js'

const mcpState = vi.hoisted(() => ({
  clients: [],
  transports: [],
  toolCalls: [],
  nextToolError: undefined,
}))

vi.mock('@modelcontextprotocol/sdk/client/index.js', () => ({
  Client: class {
    closeCount = 0

    constructor() {
      mcpState.clients.push(this)
    }

    async connect(transport) {
      this.transport = transport
    }

    async callTool(call) {
      mcpState.toolCalls.push({
        ...call,
        accessToken: this.transport.authProvider.tokens()?.access_token,
      })
      if (mcpState.nextToolError) throw mcpState.nextToolError
      if (call.name === 'get_addresses') {
        return {
          structuredContent: {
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
          },
        }
      }
      if (call.name === 'search_restaurants') {
        return { structuredContent: { restaurants: [{ id: 'restaurant-1', name: 'Pizza Place' }] } }
      }
      if (call.name === 'search_menu') {
        return {
          structuredContent: {
            items: [{
              menu_item_id: 'menu-item-1',
              restaurant_id: 'restaurant-1',
              name: 'Margherita Pizza',
              price: 240,
              variantsV2: [{
                groupId: 'size-group',
                name: 'Size',
                variations: [{ id: 'large-id', name: 'Large', price: 80 }],
              }],
              addons: [{
                groupId: 'addon-group',
                groupName: 'Extras',
                choices: [{ id: 'cheese-id', name: 'Extra cheese', price: 40 }],
              }],
            }],
          },
        }
      }
      if (call.name === 'update_food_cart') {
        return {
          structuredContent: {
            data: {
              cart_id: 'cart-1',
              restaurant: { id: 'restaurant-1', name: 'Pizza Place' },
              items: [],
              pricing: { item_total: 0, delivery_charge: 0, taxes_and_charges: 0, to_pay: 0 },
            },
          },
        }
      }
      if (call.name === 'get_food_cart') {
        return {
          structuredContent: {
            data: {
              cart_id: 'cart-1',
              restaurant: { id: 'restaurant-1', name: 'Pizza Place' },
              items: [],
              pricing: { item_total: 0, delivery_charge: 0, taxes_and_charges: 0, to_pay: 0 },
            },
            addressId: 'address-fixture-1',
          },
        }
      }
      if (call.name === 'fetch_food_coupons') {
        return {
          structuredContent: {
            coupon_sections: [{
              title: 'Offers',
              coupons: [{ id: 'SAVE10', applicable: true, title: 'Save ₹10' }],
            }],
            summary: { total_coupons: 1, applicable_coupons: 1, sections_count: 1 },
          },
        }
      }
      if (call.name === 'apply_food_coupon') {
        return {
          structuredContent: {
            data: {
              cart_id: 'cart-1',
              pricing: { item_total: 240, coupon_discount: 10, to_pay: 230 },
              offers: { coupon_applied: 'SAVE10', coupon_discount: 10 },
            },
          },
        }
      }
      if (call.name === 'search_restaurants_dineout') {
        return { structuredContent: { restaurants: [] } }
      }
      return { structuredContent: { restaurant: { id: 'restaurant-1', name: 'Pizza Place' }, categories: [] } }
    }

    async close() {
      this.closeCount += 1
    }
  },
}))

vi.mock('@modelcontextprotocol/sdk/client/streamableHttp.js', () => ({
  StreamableHTTPClientTransport: class {
    constructor(url, options) {
      this.url = url
      this.authProvider = options.authProvider
      mcpState.transports.push(this)
    }
  },
}))

vi.mock('@modelcontextprotocol/sdk/client/auth.js', () => ({
  auth: async (provider, options) => {
    if (options.authorizationCode) {
      provider.saveTokens({ access_token: 'test-food-access-token' })
      return 'AUTHORIZED'
    }
    const state = provider.state()
    provider.saveCodeVerifier('test-pkce-verifier')
    provider.saveClientInformation({ client_id: 'test-food-client' })
    provider.redirectToAuthorization(new URL(`https://swiggy.test/authorize?state=${state}`))
    return 'REDIRECT'
  },
  UnauthorizedError: class UnauthorizedError extends Error {},
}))

vi.mock('@modelcontextprotocol/sdk/server/auth/errors.js', () => ({
  InvalidGrantError: class InvalidGrantError extends Error {},
}))

import { createMcpHandler } from './mcp.mjs'

function makeResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    end(body = '') {
      this.body = body
    },
  }
}

async function request(handler, method, url, { cookie, body } = {}) {
  const request = Readable.from(body === undefined ? [] : [JSON.stringify(body)])
  request.method = method
  request.url = url
  request.headers = {
    host: 'localhost:5173',
    ...(cookie ? { cookie } : {}),
  }
  const response = makeResponse()
  await handler(request, response)
  return {
    statusCode: response.statusCode,
    headers: response.headers,
    body: response.body ? JSON.parse(response.body) : undefined,
  }
}

async function authenticateFood(handler) {
  return authenticateServer(handler, 'food')
}

async function authenticateServer(handler, serverName, existingCookie) {
  const start = await request(
    handler,
    'GET',
    `/api/mcp/oauth/start/${serverName}?returnTo=%2Fcelebrations`,
    { cookie: existingCookie },
  )
  const cookie = existingCookie || start.headers['set-cookie'].split(';', 1)[0]
  const state = new URL(start.headers.location).searchParams.get('state')
  await request(
    handler,
    'GET',
    `/api/mcp/oauth/callback/${serverName}?code=test-code&state=${encodeURIComponent(state)}`,
    { cookie },
  )
  return cookie
}

async function callFoodTool(handler, cookie, tool, args) {
  return request(handler, 'POST', '/api/mcp/tools/call', {
    cookie,
    body: { server: 'food', tool, arguments: args },
  })
}

beforeEach(() => {
  mcpState.clients.length = 0
  mcpState.transports.length = 0
  mcpState.toolCalls.length = 0
  mcpState.nextToolError = undefined
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('authenticated Food MCP tool calls', () => {
  it('initializes one authenticated client and reuses it for search and menu retrieval', async () => {
    const handler = createMcpHandler()
    const cookie = await authenticateFood(handler)
    const addressResult = await callFoodTool(handler, cookie, 'get_addresses', {})

    expect(addressResult).toMatchObject({
      statusCode: 200,
      body: { mode: 'live', result: { addresses: [{ id: 'address-fixture-1' }] } },
    })
    const selectedAddressId = addressResult.body.result.addresses[0].id
    const search = await callFoodTool(handler, cookie, 'search_restaurants', {
      query: 'pizza',
      addressId: selectedAddressId,
    })
    const menu = await callFoodTool(handler, cookie, 'get_restaurant_menu', {
      restaurantId: 'restaurant-1',
      addressId: selectedAddressId,
    })

    expect(search).toMatchObject({
      statusCode: 200,
      body: { mode: 'live', result: { restaurants: [{ id: 'restaurant-1', name: 'Pizza Place' }] } },
    })
    expect(menu).toMatchObject({
      statusCode: 200,
      body: { mode: 'live', result: { restaurant: { id: 'restaurant-1', name: 'Pizza Place' }, categories: [] } },
    })
    expect(mcpState.clients).toHaveLength(1)
    expect(mcpState.transports).toHaveLength(1)
    expect(mcpState.toolCalls.map(call => call.name)).toEqual([
      'get_addresses',
      'search_restaurants',
      'get_restaurant_menu',
    ])
    expect(mcpState.toolCalls.map(call => call.arguments)).toEqual([
      {},
      { query: 'pizza', addressId: 'address-fixture-1' },
      { restaurantId: 'restaurant-1', addressId: 'address-fixture-1' },
    ])
    expect(mcpState.toolCalls.every(call => call.accessToken === 'test-food-access-token')).toBe(true)
    expect(mcpState.clients[0].closeCount).toBe(0)
  })

  it('returns the MCP tool error without masking it with a client reference error', async () => {
    const handler = createMcpHandler()
    const cookie = await authenticateFood(handler)
    const addressResult = await callFoodTool(handler, cookie, 'get_addresses', {})
    mcpState.nextToolError = new Error('Swiggy Food service unavailable')

    const response = await callFoodTool(handler, cookie, 'search_restaurants', {
      query: 'pizza',
      addressId: addressResult.body.result.addresses[0].id,
    })

    expect(response.statusCode).toBe(502)
    expect(response.body).toMatchObject({
      mode: 'demo',
      needsAuth: false,
      error: 'Swiggy Food service unavailable',
    })
    expect(response.body.error).not.toContain('client is not defined')
    expect(mcpState.clients[0].closeCount).toBe(0)
  })

  it('does not expose upstream address details in saved-address error messages', async () => {
    const handler = createMcpHandler()
    const cookie = await authenticateFood(handler)
    mcpState.nextToolError = new Error('Test-only saved address details')

    const response = await callFoodTool(handler, cookie, 'get_addresses', {})

    expect(response.statusCode).toBe(502)
    expect(response.body.error).toBe('Unable to retrieve saved Swiggy Food addresses')
    expect(response.body.error).not.toContain('Test-only saved address details')
  })

  it('uses authenticated search, menu, cart, and coupon tools with the documented argument names', async () => {
    const handler = createMcpHandler()
    const cookie = await authenticateFood(handler)
    const addressId = 'address-fixture-1'
    const searchMenu = await callFoodTool(handler, cookie, 'search_menu', {
      query: 'Margherita Pizza',
      addressId,
      restaurantIdOfAddedItem: 'restaurant-1',
      vegFilter: 1,
    })
    const cartItem = {
      menu_item_id: 'menu-item-1',
      quantity: 2,
      variantsV2: [{ group_id: 'size-group', variation_id: 'large-id' }],
      addons: [{ choice_id: 'cheese-id', group_id: 'addon-group', name: 'Extra cheese', price: 40 }],
    }
    const update = await callFoodTool(handler, cookie, 'update_food_cart', {
      restaurantId: 'restaurant-1',
      restaurantName: 'Pizza Place',
      addressId,
      cartItems: [cartItem],
    })
    const currentCart = await callFoodTool(handler, cookie, 'get_food_cart', {
      addressId,
      restaurantName: 'Pizza Place',
    })
    const coupons = await callFoodTool(handler, cookie, 'fetch_food_coupons', {
      restaurantId: 'restaurant-1',
      addressId,
    })
    const applied = await callFoodTool(handler, cookie, 'apply_food_coupon', {
      couponCode: 'SAVE10',
      addressId,
      cartId: 'cart-1',
    })

    expect(searchMenu).toMatchObject({
      statusCode: 200,
      body: { mode: 'live', result: { items: [{ menu_item_id: 'menu-item-1' }] } },
    })
    expect(update.statusCode).toBe(200)
    expect(currentCart.statusCode).toBe(200)
    expect(coupons).toMatchObject({
      statusCode: 200,
      body: { mode: 'live', result: { coupon_sections: [{ coupons: [{ id: 'SAVE10' }] }] } },
    })
    expect(applied).toMatchObject({
      statusCode: 200,
      body: { mode: 'live', result: { offers: { coupon_applied: 'SAVE10' } } },
    })
    expect(mcpState.clients).toHaveLength(1)
    expect(mcpState.toolCalls.map(call => call.name)).toEqual([
      'search_menu',
      'update_food_cart',
      'get_food_cart',
      'fetch_food_coupons',
      'apply_food_coupon',
    ])
    expect(mcpState.toolCalls.every(call => call.accessToken === 'test-food-access-token')).toBe(true)
    expect(mcpState.toolCalls[1].arguments.cartItems).toEqual([cartItem])
    expect(mcpState.toolCalls[4].arguments).toEqual({
      couponCode: 'SAVE10',
      addressId,
      cartId: 'cart-1',
    })
  })

  it('rejects ambiguous or malformed cart customizations without calling Swiggy', async () => {
    const handler = createMcpHandler()
    const cookie = await authenticateFood(handler)
    const response = await callFoodTool(handler, cookie, 'update_food_cart', {
      restaurantId: 'restaurant-1',
      addressId: 'address-fixture-1',
      cartItems: [{
        menu_item_id: 'menu-item-1',
        quantity: 1,
        variants: [{ group_id: 'legacy-group', variation_id: 'legacy-variant' }],
        variantsV2: [{ group_id: 'new-group', variation_id: 'new-variant' }],
      }],
    })

    expect(response.statusCode).toBe(400)
    expect(response.body.error).toBe('Use either legacy variants or variantsV2, not both')
    expect(mcpState.toolCalls).toEqual([])
  })

  it('clears the expired Food client and reports that reauthentication is required', async () => {
    const handler = createMcpHandler()
    const cookie = await authenticateFood(handler)
    mcpState.nextToolError = new UnauthorizedError('expired test credentials')

    const response = await callFoodTool(handler, cookie, 'get_food_cart', {
      addressId: 'address-fixture-1',
    })

    expect(response.statusCode).toBe(401)
    expect(response.body).toMatchObject({ mode: 'demo', needsAuth: true })
    expect(response.body.error).toBe('Swiggy authorization is required or has expired')
    expect(mcpState.clients[0].closeCount).toBe(1)
  })

  it('keeps real order placement disabled', async () => {
    const handler = createMcpHandler()
    const cookie = await authenticateFood(handler)

    const response = await callFoodTool(handler, cookie, 'place_food_order', {
      addressId: 'address-fixture-1',
    })

    expect(response.statusCode).toBe(400)
    expect(response.body.error).toBe('This Swiggy MCP tool is not enabled in Swiggy Campus')
    expect(mcpState.toolCalls).toEqual([])
  })
})

describe('Dineout saved-address location resolution', () => {
  it('reports missing Google configuration without attempting address resolution', async () => {
    const handler = createMcpHandler({})
    const cookie = await authenticateFood(handler)

    const response = await request(handler, 'POST', '/api/mcp/dineout/geocode', {
      cookie,
      body: { addressId: 'address-fixture-1' },
    })

    expect(response.statusCode).toBe(503)
    expect(response.body.error).toContain('not configured')
    expect(mcpState.toolCalls).toEqual([])
  })

  it('rechecks the selected Food address and returns validated Google coordinates', async () => {
    const handler = createMcpHandler({ GOOGLE_MAPS_GEOCODING_API_KEY: 'test-geocoding-key' })
    const cookie = await authenticateFood(handler)
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: 'OK',
      results: [{
        partial_match: false,
        address_components: [{ short_name: 'IN', types: ['country', 'political'] }],
        geometry: { location: { lat: 30.3165, lng: 78.0322 } },
      }],
    }), { status: 200, headers: { 'content-type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)

    const response = await request(handler, 'POST', '/api/mcp/dineout/geocode', {
      cookie,
      body: { addressId: 'address-fixture-1' },
    })

    expect(response).toMatchObject({
      statusCode: 200,
      body: { mode: 'resolved', latitude: 30.3165, longitude: 78.0322 },
    })
    expect(mcpState.toolCalls.at(-1)).toMatchObject({
      name: 'get_addresses',
      arguments: { explicitAddressId: 'address-fixture-1' },
      accessToken: 'test-food-access-token',
    })
    const googleRequest = new URL(fetchMock.mock.calls[0][0])
    expect(googleRequest.origin).toBe('https://maps.googleapis.com')
    expect(googleRequest.searchParams.get('address')).toBe('Test-only address')
    expect(googleRequest.searchParams.get('components')).toBe('country:IN')
    expect(googleRequest.searchParams.get('key')).toBe('test-geocoding-key')
  })

  it('rejects unresolved addresses without exposing their address line', async () => {
    const handler = createMcpHandler({ GOOGLE_MAPS_GEOCODING_API_KEY: 'test-geocoding-key' })
    const cookie = await authenticateFood(handler)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: 'ZERO_RESULTS',
      results: [],
    }), { status: 200, headers: { 'content-type': 'application/json' } })))

    const response = await request(handler, 'POST', '/api/mcp/dineout/geocode', {
      cookie,
      body: { addressId: 'address-fixture-1' },
    })

    expect(response.statusCode).toBe(422)
    expect(response.body.error).toContain('could not resolve this saved address')
    expect(response.body.error).not.toContain('Test-only address')
  })

  it.each([
    [
      'API_NOT_ACTIVATED',
      { status: 'REQUEST_DENIED', error_message: 'This API project is not authorized to use this API.' },
      200,
      'API is not enabled',
    ],
    [
      'BILLING_ISSUE',
      { status: 'REQUEST_DENIED', error_message: 'Billing has not been enabled on your account.' },
      200,
      'billing needs attention',
    ],
    [
      'INVALID_API_KEY',
      { status: 'REQUEST_DENIED', error_message: 'The provided API key is invalid.' },
      200,
      'key is invalid or inactive',
    ],
    [
      'API_KEY_RESTRICTIONS',
      { status: 'REQUEST_DENIED', error_message: 'Requests from this HTTP referrer are blocked.' },
      403,
      'key restrictions do not allow',
    ],
    [
      'QUOTA_EXCEEDED',
      { status: 'OVER_QUERY_LIMIT', error_message: 'Daily request quota exceeded.' },
      200,
      'quota or daily limit was exceeded',
    ],
    [
      'REQUEST_DENIED',
      { status: 'REQUEST_DENIED' },
      200,
      'Google denied the Geocoding request',
    ],
  ])('classifies Google %s responses without exposing provider details', async (
    category,
    googlePayload,
    googleHttpStatus,
    expectedMessage,
  ) => {
    const handler = createMcpHandler({ GOOGLE_MAPS_GEOCODING_API_KEY: 'test-geocoding-key' })
    const cookie = await authenticateFood(handler)
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(googlePayload), {
      status: googleHttpStatus,
      headers: { 'content-type': 'application/json' },
    })))

    const response = await request(handler, 'POST', '/api/mcp/dineout/geocode', {
      cookie,
      body: { addressId: 'address-fixture-1' },
    })

    expect(response.statusCode).toBe(503)
    expect(response.body.error).toContain(expectedMessage)
    if (googlePayload.error_message) {
      expect(response.body.error).not.toContain(googlePayload.error_message)
    }
    expect(log).toHaveBeenCalledWith('[swiggy-mcp] Google Geocoding failure', {
      category,
      httpStatus: googleHttpStatus,
    })
    const logged = JSON.stringify(log.mock.calls)
    expect(logged).not.toContain('Test-only address')
    expect(logged).not.toContain('test-geocoding-key')
  })

  it('classifies network failures and logs no request details', async () => {
    const handler = createMcpHandler({ GOOGLE_MAPS_GEOCODING_API_KEY: 'test-geocoding-key' })
    const cookie = await authenticateFood(handler)
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Contains sensitive request data')))

    const response = await request(handler, 'POST', '/api/mcp/dineout/geocode', {
      cookie,
      body: { addressId: 'address-fixture-1' },
    })

    expect(response.statusCode).toBe(502)
    expect(response.body.error).toContain('could not reach Google Geocoding')
    expect(response.body.error).not.toContain('sensitive request data')
    expect(log).toHaveBeenCalledWith('[swiggy-mcp] Google Geocoding failure', {
      category: 'NETWORK_FAILURE',
    })
    expect(JSON.stringify(log.mock.calls)).not.toContain('test-geocoding-key')
  })

  it('classifies malformed Google responses without returning their contents', async () => {
    const handler = createMcpHandler({ GOOGLE_MAPS_GEOCODING_API_KEY: 'test-geocoding-key' })
    const cookie = await authenticateFood(handler)
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('sensitive malformed response', {
      status: 200,
    })))

    const response = await request(handler, 'POST', '/api/mcp/dineout/geocode', {
      cookie,
      body: { addressId: 'address-fixture-1' },
    })

    expect(response.statusCode).toBe(502)
    expect(response.body.error).toContain('invalid response')
    expect(response.body.error).not.toContain('sensitive malformed response')
    expect(log).toHaveBeenCalledWith('[swiggy-mcp] Google Geocoding failure', {
      category: 'INVALID_RESPONSE',
      httpStatus: 200,
    })
  })

  it('forwards coordinates through the authenticated Dineout MCP tool schema', async () => {
    const handler = createMcpHandler()
    const foodCookie = await authenticateFood(handler)
    const cookie = await authenticateServer(handler, 'dineout', foodCookie)

    const response = await request(handler, 'POST', '/api/mcp/tools/call', {
      cookie,
      body: {
        server: 'dineout',
        tool: 'search_restaurants_dineout',
        arguments: { query: 'Italian', latitude: 30.3165, longitude: 78.0322 },
      },
    })

    expect(response).toMatchObject({ statusCode: 200, body: { mode: 'live' } })
    expect(mcpState.toolCalls.at(-1)).toMatchObject({
      name: 'search_restaurants_dineout',
      arguments: { query: 'Italian', latitude: 30.3165, longitude: 78.0322 },
      accessToken: 'test-food-access-token',
    })
  })
})
