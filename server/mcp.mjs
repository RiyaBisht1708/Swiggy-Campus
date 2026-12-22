import { randomBytes, randomUUID } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { auth, UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { InvalidGrantError } from '@modelcontextprotocol/sdk/server/auth/errors.js'

const SESSION_COOKIE = 'sc_mcp_session'
const SESSION_TTL_MS = 24 * 60 * 60 * 1000
const MAX_BODY_BYTES = 16 * 1024
const SERVERS = {
  food: {
    endpoint: 'https://mcp.swiggy.com/food',
    tools: new Set([
      'get_addresses',
      'search_restaurants',
      'get_restaurant_menu',
      'search_menu',
      'update_food_cart',
      'get_food_cart',
      'fetch_food_coupons',
      'apply_food_coupon',
    ]),
  },
  dineout: {
    endpoint: 'https://mcp.swiggy.com/dineout',
    tools: new Set(['search_restaurants_dineout', 'get_restaurant_details']),
  },
}

const sessions = new Map()

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function createSession() {
  const session = {
    connections: new Map(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  }
  const id = randomBytes(32).toString('base64url')
  sessions.set(id, session)
  return { id, session }
}

function readCookie(request) {
  const cookie = request.headers.cookie || ''
  const entry = cookie
    .split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(`${SESSION_COOKIE}=`))
  const id = entry?.slice(SESSION_COOKIE.length + 1) || ''
  return /^[A-Za-z0-9_-]{43}$/.test(id) ? id : ''
}

function getSession(request, create = false) {
  const id = readCookie(request)
  const session = sessions.get(id)
  if (session && session.expiresAt > Date.now()) {
    session.expiresAt = Date.now() + SESSION_TTL_MS
    return { id, session, isNew: false }
  }
  if (id) sessions.delete(id)
  return create ? { ...createSession(), isNew: true } : null
}

function setSessionCookie(response, id, origin) {
  const secure = new URL(origin).protocol === 'https:' ? '; Secure' : ''
  response.setHeader(
    'set-cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure}`
  )
}

function getPublicOrigin(request, env, requireOAuthHost = false) {
  const configured = env.SWIGGY_MCP_REDIRECT_BASE_URL?.trim()
  if (configured) {
    const url = new URL(configured)
    if (
      (url.protocol !== 'https:' && url.hostname !== 'localhost') ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    ) {
      throw new Error('SWIGGY_MCP_REDIRECT_BASE_URL must be an HTTPS origin (localhost is allowed for development)')
    }
    if (request.headers.host && url.host.toLowerCase() !== request.headers.host.toLowerCase()) {
      throw new Error('The request host does not match SWIGGY_MCP_REDIRECT_BASE_URL')
    }
    return url.origin
  }

  const host = request.headers.host
  if (!host) throw new Error('The local MCP callback requires a localhost host')
  const url = new URL(`http://${host}`)
  const localHosts = requireOAuthHost ? ['localhost'] : ['localhost', '127.0.0.1']
  if (!localHosts.includes(url.hostname)) {
    throw new Error('Open Swiggy Campus at http://localhost to start local OAuth')
  }
  return url.origin
}

function connectionFor(session, serverName) {
  let connection = session.connections.get(serverName)
  if (!connection) {
    connection = {
      tokens: undefined,
      clientInformation: undefined,
      discoveryState: undefined,
      pendingState: undefined,
      pendingExpiresAt: 0,
      codeVerifier: undefined,
      returnTo: '/',
      client: undefined,
      clientPromise: undefined,
    }
    session.connections.set(serverName, connection)
  }
  return connection
}

function safeReturnTo(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return '/'
  }
  const url = new URL(value, 'http://localhost')
  return url.origin === 'http://localhost' ? `${url.pathname}${url.search}${url.hash}` : '/'
}

function addQuery(path, key, value) {
  const url = new URL(path, 'http://localhost')
  url.searchParams.set(key, value)
  return `${url.pathname}${url.search}${url.hash}`
}

function json(response, statusCode, value) {
  response.statusCode = statusCode
  response.setHeader('content-type', 'application/json; charset=utf-8')
  response.setHeader('cache-control', 'no-store')
  response.setHeader('x-content-type-options', 'nosniff')
  response.end(JSON.stringify(value))
}

function redirect(response, path) {
  response.statusCode = 302
  response.setHeader('location', path)
  response.setHeader('cache-control', 'no-store')
  response.end()
}

async function readJson(request) {
  let body = ''
  for await (const chunk of request) {
    body += chunk
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
      const error = new Error('Request body is too large')
      error.statusCode = 413
      throw error
    }
  }
  try {
    return JSON.parse(body || '{}')
  } catch {
    const error = new Error('Request body must be valid JSON')
    error.statusCode = 400
    throw error
  }
}

function validateToolArguments(serverName, tool, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Tool arguments must be an object')
  }
  const args = value
  const query = typeof args.query === 'string' ? args.query.trim() : ''
  const hasLatitude = typeof args.latitude === 'number' && Number.isFinite(args.latitude)
  const hasLongitude = typeof args.longitude === 'number' && Number.isFinite(args.longitude)
  const hasAddressId = typeof args.addressId === 'string' && Boolean(args.addressId.trim())
  const validateFoodAddressId = () => {
    if (!hasAddressId) throw new Error('Select a saved delivery address before using this Food tool')
    if (
      args.addressId.trim().length > 64 ||
      !/^[A-Za-z0-9_-]+$/.test(args.addressId.trim())
    ) {
      throw new Error('Provide a valid saved Swiggy delivery address ID')
    }
  }
  const validateFoodLocation = () => {
    if (hasLatitude !== hasLongitude) throw new Error('Provide both latitude and longitude')
    if (hasLatitude && (Math.abs(args.latitude) > 90 || Math.abs(args.longitude) > 180)) {
      throw new Error('Latitude or longitude is outside the valid range')
    }
    if (hasAddressId && hasLatitude) {
      throw new Error('Provide either a saved address or a coordinate pair, not both')
    }
    if (hasAddressId) validateFoodAddressId()
    if (!hasAddressId && !hasLatitude) {
      throw new Error('Select a saved delivery address before using this Food tool')
    }
  }
  if (hasLatitude !== hasLongitude) throw new Error('Provide both latitude and longitude')
  if (hasLatitude && (Math.abs(args.latitude) > 90 || Math.abs(args.longitude) > 180)) {
    throw new Error('Latitude or longitude is outside the valid range')
  }

  if (serverName === 'food' && tool === 'get_addresses') {
    const { page, pageSize, explicitAddressId } = args
    if (page !== undefined && (!Number.isInteger(page) || page < 1)) {
      throw new Error('Address page must be a positive integer')
    }
    if (pageSize !== undefined && (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 10)) {
      throw new Error('Address page size must be between 1 and 10')
    }
    if (explicitAddressId !== undefined && (
      typeof explicitAddressId !== 'string' || !explicitAddressId.trim()
    )) {
      throw new Error('A valid saved address ID is required')
    }
    return {
      ...(page === undefined ? {} : { page }),
      ...(pageSize === undefined ? {} : { pageSize }),
      ...(explicitAddressId === undefined ? {} : { explicitAddressId }),
    }
  }

  if (serverName === 'food' && tool === 'search_restaurants') {
    if (!query || query.length > 256) throw new Error('Enter a search query up to 256 characters')
    validateFoodLocation()
    return {
      query,
      ...(hasAddressId ? { addressId: args.addressId.trim() } : {
        latitude: args.latitude,
        longitude: args.longitude,
      }),
      ...(args.offset === undefined ? {} : { offset: validateOffset(args.offset) }),
    }
  }

  if (serverName === 'food' && tool === 'get_restaurant_menu') {
    if (typeof args.restaurantId !== 'string' || !args.restaurantId.trim()) {
      throw new Error('Select a restaurant from the live search results first')
    }
    validateFoodLocation()
    const page = args.page === undefined ? undefined : args.page
    const pageSize = args.pageSize === undefined ? undefined : args.pageSize
    if (page !== undefined && (!Number.isInteger(page) || page < 1)) {
      throw new Error('Menu page must be a positive integer')
    }
    if (pageSize !== undefined && (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 8)) {
      throw new Error('Menu page size must be between 1 and 8')
    }
    return {
      restaurantId: args.restaurantId.trim(),
      ...(hasAddressId ? { addressId: args.addressId.trim() } : {
        latitude: args.latitude,
        longitude: args.longitude,
      }),
      ...(page === undefined ? {} : { page }),
      ...(pageSize === undefined ? {} : { pageSize }),
    }
  }

  if (serverName === 'food' && tool === 'search_menu') {
    if (!query || query.length > 256) throw new Error('Enter a menu search query up to 256 characters')
    validateFoodLocation()
    if (
      args.restaurantIdOfAddedItem !== undefined &&
      (typeof args.restaurantIdOfAddedItem !== 'string' || !args.restaurantIdOfAddedItem.trim())
    ) {
      throw new Error('A valid restaurant ID is required for a scoped menu search')
    }
    if (args.vegFilter !== undefined && args.vegFilter !== 0 && args.vegFilter !== 1) {
      throw new Error('The veg filter must be 0 or 1')
    }
    return {
      query,
      ...(hasAddressId ? { addressId: args.addressId.trim() } : {
        latitude: args.latitude,
        longitude: args.longitude,
      }),
      ...(args.restaurantIdOfAddedItem === undefined
        ? {}
        : { restaurantIdOfAddedItem: args.restaurantIdOfAddedItem.trim() }),
      ...(args.vegFilter === undefined ? {} : { vegFilter: args.vegFilter }),
      ...(args.offset === undefined ? {} : { offset: validateOffset(args.offset) }),
    }
  }

  if (serverName === 'food' && tool === 'update_food_cart') {
    if (typeof args.restaurantId !== 'string' || !args.restaurantId.trim()) {
      throw new Error('A live restaurant ID is required to update the Food cart')
    }
    validateFoodLocation()
    if (!Array.isArray(args.cartItems)) throw new Error('Food cart items must be an array')
    const cartItems = args.cartItems.map((item, index) => validateFoodCartItem(item, index))
    if (args.restaurantName !== undefined && typeof args.restaurantName !== 'string') {
      throw new Error('Restaurant name must be a string')
    }
    if (args.cutleryOptIn !== undefined && typeof args.cutleryOptIn !== 'boolean') {
      throw new Error('Cutlery preference must be a boolean')
    }
    return {
      restaurantId: args.restaurantId.trim(),
      cartItems,
      ...(hasAddressId ? { addressId: args.addressId.trim() } : {
        latitude: args.latitude,
        longitude: args.longitude,
      }),
      ...(args.restaurantName === undefined ? {} : { restaurantName: args.restaurantName }),
      ...(args.cutleryOptIn === undefined ? {} : { cutleryOptIn: args.cutleryOptIn }),
    }
  }

  if (serverName === 'food' && tool === 'get_food_cart') {
    validateFoodAddressId()
    if (args.restaurantName !== undefined && typeof args.restaurantName !== 'string') {
      throw new Error('Restaurant name must be a string')
    }
    return {
      addressId: args.addressId.trim(),
      ...(args.restaurantName === undefined ? {} : { restaurantName: args.restaurantName }),
    }
  }

  if (serverName === 'food' && tool === 'fetch_food_coupons') {
    if (typeof args.restaurantId !== 'string' || !args.restaurantId.trim()) {
      throw new Error('A live restaurant and saved delivery address are required to fetch Food coupons')
    }
    validateFoodAddressId()
    if (args.couponCode !== undefined && typeof args.couponCode !== 'string') {
      throw new Error('Coupon code must be a string')
    }
    return {
      restaurantId: args.restaurantId.trim(),
      addressId: args.addressId.trim(),
      ...(args.couponCode === undefined ? {} : { couponCode: args.couponCode.trim() }),
    }
  }

  if (serverName === 'food' && tool === 'apply_food_coupon') {
    if (typeof args.couponCode !== 'string' || !args.couponCode.trim()) {
      throw new Error('A coupon code and saved delivery address are required')
    }
    validateFoodAddressId()
    if (args.cartId !== undefined && typeof args.cartId !== 'string') {
      throw new Error('Cart ID must be a string')
    }
    return {
      couponCode: args.couponCode.trim(),
      addressId: args.addressId.trim(),
      ...(args.cartId === undefined ? {} : { cartId: args.cartId }),
    }
  }

  if (serverName === 'dineout' && tool === 'search_restaurants_dineout') {
    if (!query || query.length > 150) throw new Error('Enter a search query up to 150 characters')
    if (!hasLatitude || !hasLongitude) throw new Error('Allow location access before searching live Dineout restaurants')
    return {
      query,
      latitude: args.latitude,
      longitude: args.longitude,
      limit: 10,
    }
  }

  if (serverName === 'dineout' && tool === 'get_restaurant_details') {
    if (typeof args.restaurantId !== 'string' || !args.restaurantId.trim()) {
      throw new Error('Select a restaurant from the live Dineout results first')
    }
    if (!hasLatitude || !hasLongitude) throw new Error('Allow location access before loading live restaurant details')
    return {
      restaurantId: args.restaurantId.trim(),
      latitude: args.latitude,
      longitude: args.longitude,
    }
  }

  throw new Error('This Swiggy MCP tool is not enabled in Swiggy Campus')
}

function validateOffset(value) {
  if (!Number.isInteger(value) || value < 0 || value > 10000) {
    throw new Error('Menu search offset must be between 0 and 10000')
  }
  return value
}

function validateFoodCartItem(value, index) {
  if (
    !isRecord(value) ||
    typeof value.menu_item_id !== 'string' ||
    !value.menu_item_id.trim() ||
    typeof value.quantity !== 'number' ||
    !Number.isFinite(value.quantity) ||
    value.quantity <= 0
  ) {
    throw new Error(`Food cart item ${index + 1} must include a menu item ID and positive quantity`)
  }

  if (value.variants !== undefined && value.variantsV2 !== undefined) {
    throw new Error('Use either legacy variants or variantsV2, not both')
  }
  const variants = value.variants === undefined
    ? undefined
    : validateFoodSelections(value.variants, 'variants', 'variation_id')
  const variantsV2 = value.variantsV2 === undefined
    ? undefined
    : validateFoodSelections(value.variantsV2, 'variantsV2', 'variation_id')
  const addons = value.addons === undefined
    ? undefined
    : validateFoodSelections(value.addons, 'addons', 'choice_id')

  return {
    menu_item_id: value.menu_item_id.trim(),
    quantity: value.quantity,
    ...(variants === undefined ? {} : { variants }),
    ...(variantsV2 === undefined ? {} : { variantsV2 }),
    ...(addons === undefined ? {} : { addons }),
  }
}

function validateFoodSelections(value, field, idField) {
  if (!Array.isArray(value)) throw new Error(`Food cart ${field} must be an array`)
  return value.map((selection, index) => {
    if (!isRecord(selection)) throw new Error(`Food cart ${field} entry ${index + 1} must be an object`)
    const groupId = selection.group_id ?? selection.groupId
    const itemId = selection[idField] ?? (idField === 'variation_id' ? selection.variationId : selection.choiceId)
    if (!isSelectionId(groupId) || !isSelectionId(itemId)) {
      throw new Error(`Food cart ${field} entry ${index + 1} must include its returned group and selection IDs`)
    }
    if (field === 'addons') {
      return {
        choice_id: itemId,
        group_id: groupId,
        ...(selection.name === undefined ? {} : { name: validateOptionalString(selection.name, 'Add-on name') }),
        ...(selection.price === undefined ? {} : { price: validateOptionalPrice(selection.price, 'Add-on price') }),
      }
    }
    return {
      variation_id: itemId,
      group_id: groupId,
      ...(selection.name === undefined ? {} : { name: validateOptionalString(selection.name, 'Variant name') }),
      ...(selection.price === undefined ? {} : { price: validateOptionalPrice(selection.price, 'Variant price') }),
    }
  })
}

function isSelectionId(value) {
  return (typeof value === 'string' && Boolean(value.trim())) ||
    (typeof value === 'number' && Number.isFinite(value))
}

function validateOptionalString(value, field) {
  if (typeof value !== 'string') throw new Error(`${field} must be a string`)
  return value
}

function validateOptionalPrice(value, field) {
  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    (typeof value === 'number' && !Number.isFinite(value))
  ) {
    throw new Error(`${field} must be a string or number`)
  }
  return value
}

class SessionOAuthProvider {
  constructor(connection, serverName, redirectUrl) {
    this.connection = connection
    this.serverName = serverName
    this.redirectUrlValue = redirectUrl
  }

  get redirectUrl() {
    return this.redirectUrlValue
  }

  get clientMetadata() {
    return {
      client_name: 'Swiggy Campus',
      redirect_uris: [this.redirectUrlValue],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }
  }

  state() {
    this.connection.pendingState = randomUUID()
    this.connection.pendingExpiresAt = Date.now() + 10 * 60 * 1000
    return this.connection.pendingState
  }

  clientInformation() {
    return this.connection.clientInformation
  }

  saveClientInformation(clientInformation) {
    this.connection.clientInformation = clientInformation
  }

  tokens() {
    return this.connection.tokens
  }

  saveTokens(tokens) {
    this.connection.tokens = tokens
  }

  redirectToAuthorization(authorizationUrl) {
    this.authorizationUrl = authorizationUrl
  }

  saveCodeVerifier(codeVerifier) {
    this.connection.codeVerifier = codeVerifier
  }

  codeVerifier() {
    if (!this.connection.codeVerifier) throw new Error('The OAuth PKCE verifier is missing')
    return this.connection.codeVerifier
  }

  saveDiscoveryState(discoveryState) {
    this.connection.discoveryState = discoveryState
  }

  discoveryState() {
    return this.connection.discoveryState
  }

  invalidateCredentials(scope) {
    if (scope === 'all' || scope === 'tokens') this.connection.tokens = undefined
    if (scope === 'all' || scope === 'client') this.connection.clientInformation = undefined
    if (scope === 'all' || scope === 'verifier') this.connection.codeVerifier = undefined
    if (scope === 'all' || scope === 'discovery') this.connection.discoveryState = undefined
  }
}

function extractToolData(result) {
  if (result?.isError) {
    const message = result.content?.find(item => item.type === 'text')?.text
    throw new Error(message || 'Swiggy MCP reported a tool error')
  }

  let payload = result?.structuredContent
  if (!payload) {
    const text = result?.content?.find(item => item.type === 'text')?.text
    if (!text) throw new Error('Swiggy MCP returned no structured tool data')
    try {
      payload = JSON.parse(text)
    } catch {
      throw new Error('Swiggy MCP returned an unsupported tool response')
    }
  }

  if (payload && typeof payload === 'object' && payload.success === false) {
    throw new Error(payload.error?.message || 'Swiggy MCP reported a tool error')
  }
  if (payload && typeof payload === 'object' && payload.success === true && 'data' in payload) return payload.data
  if (payload && typeof payload === 'object' && 'data' in payload && typeof payload.data === 'object') return payload.data
  return payload
}

async function closeConnection(connection) {
  const pendingClient = connection.clientPromise
  if (pendingClient) await pendingClient.catch(() => {})
  const client = connection.client
  connection.client = undefined
  connection.clientPromise = undefined
  if (client) await client.close().catch(() => {})
}

async function getConnectedClient(session, serverName, redirectUrl) {
  const server = SERVERS[serverName]
  const connection = connectionFor(session, serverName)
  if (connection.client) return connection.client
  if (connection.clientPromise) return connection.clientPromise

  const provider = new SessionOAuthProvider(connection, serverName, redirectUrl)
  const client = new Client({ name: 'swiggy-campus', version: '1.0.0' }, { capabilities: {} })
  const transport = new StreamableHTTPClientTransport(new URL(server.endpoint), { authProvider: provider })
  connection.clientPromise = client.connect(transport).then(() => {
    connection.client = client
    return client
  }).catch(async error => {
    await client.close().catch(() => {})
    throw error
  }).finally(() => {
    connection.clientPromise = undefined
  })
  return connection.clientPromise
}

async function callTool(session, serverName, tool, args, redirectUrl) {
  const connection = connectionFor(session, serverName)
  try {
    const client = await getConnectedClient(session, serverName, redirectUrl)
    const result = await client.callTool({ name: tool, arguments: args })
    return extractToolData(result)
  } catch (error) {
    if (error instanceof UnauthorizedError || error instanceof InvalidGrantError) {
      connection.tokens = undefined
      await closeConnection(connection)
      const unauthorized = new Error('Swiggy authorization is required or has expired')
      unauthorized.statusCode = 401
      unauthorized.needsAuth = true
      throw unauthorized
    }
    if (serverName === 'food' && tool === 'get_addresses') {
      throw new Error('Unable to retrieve saved Swiggy Food addresses')
    }
    throw error
  }
}

function httpError(message, statusCode) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

const geocodingFailureMessages = {
  API_NOT_ACTIVATED: 'Google Geocoding API is not enabled for this project. Enable the API in Google Cloud and retry.',
  API_KEY_RESTRICTIONS: 'The Google Geocoding key restrictions do not allow this server request. Check its API and application restrictions.',
  BILLING_ISSUE: 'Google Maps billing needs attention for this project. Check the linked billing account.',
  INVALID_API_KEY: 'The server-side Google Geocoding key is invalid or inactive. Check the key configuration.',
  QUOTA_EXCEEDED: 'Google Geocoding quota or daily limit was exceeded. Check API quotas and billing limits.',
  REQUEST_DENIED: 'Google denied the Geocoding request. Check API enablement, billing, and key restrictions.',
  INVALID_REQUEST: 'Google rejected the geocoding request. Check the saved address and request configuration.',
  UPSTREAM_ERROR: 'Google Geocoding is temporarily unavailable. Try again or use browser location.',
  HTTP_ERROR: 'Google Geocoding returned an HTTP error. Check server configuration and retry.',
  NETWORK_FAILURE: 'The server could not reach Google Geocoding. Check network access and retry.',
  NETWORK_TIMEOUT: 'The Google Geocoding request timed out. Retry or use browser location.',
  INVALID_RESPONSE: 'Google Geocoding returned an invalid response. Check server configuration and retry.',
  UNKNOWN_API_ERROR: 'Google Geocoding returned an unrecognized error. Check server-side API configuration.',
}

function classifyGeocodingFailure(status, errorMessage, httpStatus) {
  const detail = typeof errorMessage === 'string' ? errorMessage.toLowerCase() : ''
  if (/billing|billing account|payment method/.test(detail)) return 'BILLING_ISSUE'
  if (/invalid.{0,30}api key|api key.{0,30}(invalid|not valid)|key is invalid/.test(detail)) {
    return 'INVALID_API_KEY'
  }
  if (/referer|referrer|ip address|application restriction|key restriction/.test(detail)) {
    return 'API_KEY_RESTRICTIONS'
  }
  if (/not authorized to use this api|api.{0,40}(not enabled|not activated)|enable.{0,40}api/.test(detail)) {
    return 'API_NOT_ACTIVATED'
  }
  if (status === 'OVER_QUERY_LIMIT' || status === 'OVER_DAILY_LIMIT' || httpStatus === 429) {
    return 'QUOTA_EXCEEDED'
  }
  if (status === 'INVALID_REQUEST') return 'INVALID_REQUEST'
  if (status === 'REQUEST_DENIED' || status === 'PERMISSION_DENIED' || httpStatus === 401 || httpStatus === 403) {
    return 'REQUEST_DENIED'
  }
  if (status === 'UNKNOWN_ERROR' || (httpStatus >= 500 && httpStatus <= 599)) return 'UPSTREAM_ERROR'
  if (httpStatus < 200 || httpStatus >= 300) return 'HTTP_ERROR'
  return 'UNKNOWN_API_ERROR'
}

function throwGeocodingFailure(category, statusCode = 503, httpStatus) {
  console.warn('[swiggy-mcp] Google Geocoding failure', {
    category,
    ...(Number.isInteger(httpStatus) ? { httpStatus } : {}),
  })
  throw httpError(geocodingFailureMessages[category], statusCode)
}

async function geocodeSavedAddress(addressLine, apiKey) {
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json')
  url.searchParams.set('address', addressLine)
  url.searchParams.set('components', 'country:IN')
  url.searchParams.set('key', apiKey)

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)
  let response
  try {
    response = await fetch(url, { signal: controller.signal })
  } catch {
    throwGeocodingFailure(controller.signal.aborted ? 'NETWORK_TIMEOUT' : 'NETWORK_FAILURE', 502)
  } finally {
    clearTimeout(timeout)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throwGeocodingFailure(response.ok ? 'INVALID_RESPONSE' : 'HTTP_ERROR', 502, response.status)
  }
  if (!isRecord(payload)) {
    throwGeocodingFailure(response.ok ? 'INVALID_RESPONSE' : 'HTTP_ERROR', 502, response.status)
  }
  if (!response.ok) {
    const category = classifyGeocodingFailure(payload.status, payload.error_message, response.status)
    throwGeocodingFailure(category, 503, response.status)
  }
  if (payload.status === 'ZERO_RESULTS') {
    throw httpError('Google could not resolve this saved address. Try browser location or update the saved address.', 422)
  }
  if (payload.status !== 'OK') {
    const category = classifyGeocodingFailure(payload.status, payload.error_message, response.status)
    throwGeocodingFailure(category, 503, response.status)
  }
  if (!Array.isArray(payload.results)) {
    throwGeocodingFailure('INVALID_RESPONSE', 502, response.status)
  }
  if (payload.results.length !== 1 || !isRecord(payload.results[0]) || payload.results[0].partial_match === true) {
    throw httpError('Google returned an ambiguous address match. Try browser location or update the saved address.', 422)
  }

  const result = payload.results[0]
  const country = Array.isArray(result.address_components)
    ? result.address_components.find(component =>
      isRecord(component) && Array.isArray(component.types) && component.types.includes('country')
    )
    : undefined
  const location = isRecord(result.geometry) ? result.geometry.location : undefined
  if (
    !isRecord(country) ||
    country.short_name !== 'IN' ||
    !isRecord(location) ||
    typeof location.lat !== 'number' ||
    !Number.isFinite(location.lat) ||
    Math.abs(location.lat) > 90 ||
    typeof location.lng !== 'number' ||
    !Number.isFinite(location.lng) ||
    Math.abs(location.lng) > 180
  ) {
    throw httpError('Google could not resolve this saved address to a supported location. Try browser location.', 422)
  }
  return { latitude: location.lat, longitude: location.lng }
}

function getServerName(value) {
  return value === 'food' || value === 'dineout' ? value : undefined
}

export function createMcpHandler(env = process.env) {
  const handleRequest = async (request, response) => {
    const url = new URL(request.url || '/', 'http://localhost')

    if (request.method === 'GET' && url.pathname === '/api/mcp/status') {
      const origin = getPublicOrigin(request, env)
      const state = getSession(request, true)
      setSessionCookie(response, state.id, origin)
      const food = state.session.connections.get('food')
      const dineout = state.session.connections.get('dineout')
      json(response, 200, {
        mode: food?.tokens?.access_token || dineout?.tokens?.access_token ? 'authenticated' : 'demo',
        foodAuthenticated: Boolean(food?.tokens?.access_token),
        dineoutAuthenticated: Boolean(dineout?.tokens?.access_token),
      })
      return true
    }

    if (request.method === 'POST' && url.pathname === '/api/mcp/dineout/geocode') {
      const state = getSession(request)
      if (!state) {
        json(response, 401, {
          mode: 'error',
          needsFoodAuth: true,
          error: 'Connect Swiggy Food to resolve a saved delivery address.',
        })
        return true
      }
      const food = state.session.connections.get('food')
      if (!food?.tokens?.access_token) {
        json(response, 401, {
          mode: 'error',
          needsFoodAuth: true,
          error: 'Connect Swiggy Food to resolve a saved delivery address.',
        })
        return true
      }

      const apiKey = env.GOOGLE_MAPS_GEOCODING_API_KEY?.trim()
      if (!apiKey) {
        json(response, 503, {
          mode: 'error',
          error: 'Saved-address search is not configured. Use browser location or configure the server-side Google Geocoding key.',
        })
        return true
      }

      try {
        const body = await readJson(request)
        if (!isRecord(body)) throw httpError('Select a valid saved address before resolving its location.', 400)
        const addressId = typeof body.addressId === 'string' ? body.addressId : ''
        if (!addressId.trim()) throw httpError('Select a saved address before resolving its location.', 400)

        const callback = `${getPublicOrigin(request, env, true)}/api/mcp/oauth/callback/food`
        const addressResult = await callTool(
          state.session,
          'food',
          'get_addresses',
          { explicitAddressId: addressId },
          callback,
        )
        if (!isRecord(addressResult) || !Array.isArray(addressResult.addresses)) {
          throw httpError('Swiggy returned an invalid saved-address response.', 502)
        }
        const address = addressResult.addresses.find(item =>
          isRecord(item) && item.id === addressId
        )
        if (!isRecord(address) || typeof address.addressLine !== 'string' || !address.addressLine.trim()) {
          throw httpError('The selected saved address could not be verified. Reload addresses and choose again.', 404)
        }

        const coordinates = await geocodeSavedAddress(address.addressLine, apiKey)
        json(response, 200, { mode: 'resolved', ...coordinates })
      } catch (error) {
        const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 502
        json(response, statusCode, {
          mode: 'error',
          needsFoodAuth: Boolean(error?.needsAuth),
          error: error instanceof Error ? error.message : 'Unable to resolve this saved address.',
        })
      }
      return true
    }

    const authStart = url.pathname.match(/^\/api\/mcp\/oauth\/start\/(food|dineout)$/)
    if (request.method === 'GET' && authStart) {
      const serverName = getServerName(authStart[1])
      const origin = getPublicOrigin(request, env, true)
      const state = getSession(request, true)
      const connection = connectionFor(state.session, serverName)
      const callback = `${origin}/api/mcp/oauth/callback/${serverName}`
      const provider = new SessionOAuthProvider(connection, serverName, callback)
      connection.returnTo = safeReturnTo(url.searchParams.get('returnTo'))
      setSessionCookie(response, state.id, origin)

      if (url.searchParams.get('reauthorize') === '1') {
        await closeConnection(connection)
        provider.invalidateCredentials('tokens')
      }

      try {
        const result = await auth(provider, {
          serverUrl: SERVERS[serverName].endpoint,
          scope: 'mcp:tools',
        })
        if (result === 'REDIRECT' && provider.authorizationUrl) {
          redirect(response, provider.authorizationUrl.toString())
        } else {
          redirect(response, addQuery(connection.returnTo, 'mcp', 'connected'))
        }
      } catch {
        redirect(response, addQuery(connection.returnTo, 'mcp', 'error'))
      }
      return true
    }

    const authCallback = url.pathname.match(/^\/api\/mcp\/oauth\/callback\/(food|dineout)$/)
    if (request.method === 'GET' && authCallback) {
      const serverName = getServerName(authCallback[1])
      const origin = getPublicOrigin(request, env, true)
      const state = getSession(request)
      if (!state) {
        json(response, 401, { error: 'The local session expired. Start Swiggy authorization again.' })
        return true
      }
      setSessionCookie(response, state.id, origin)
      const connection = state.session.connections.get(serverName)
      const code = url.searchParams.get('code')
      const callbackState = url.searchParams.get('state')
      const returnTo = safeReturnTo(connection?.returnTo)
      if (
        !connection ||
        !callbackState ||
        callbackState !== connection.pendingState ||
        connection.pendingExpiresAt < Date.now()
      ) {
        json(response, 400, { error: 'Swiggy authorization state did not match this browser session.' })
        return true
      }
      connection.pendingState = undefined
      connection.pendingExpiresAt = 0

      if (url.searchParams.has('error') || !code) {
        connection.codeVerifier = undefined
        redirect(response, addQuery(returnTo, 'mcp', 'denied'))
        return true
      }

      try {
        const callback = `${origin}/api/mcp/oauth/callback/${serverName}`
        const provider = new SessionOAuthProvider(connection, serverName, callback)
        await auth(provider, {
          serverUrl: SERVERS[serverName].endpoint,
          authorizationCode: code,
          scope: 'mcp:tools',
        })
        connection.codeVerifier = undefined
        redirect(response, addQuery(returnTo, 'mcp', 'connected'))
      } catch {
        connection.codeVerifier = undefined
        connection.tokens = undefined
        redirect(response, addQuery(returnTo, 'mcp', 'error'))
      }
      return true
    }

    if (request.method === 'GET' && url.pathname === '/api/mcp/tools') {
      const serverName = getServerName(url.searchParams.get('server'))
      const state = getSession(request)
      if (!serverName || !state) {
        json(response, 400, { mode: 'demo', tools: [], error: 'A valid server and browser session are required' })
        return true
      }
      const connection = connectionFor(state.session, serverName)
      if (!connection.tokens?.access_token) {
        json(response, 401, { mode: 'demo', tools: [], needsAuth: true, error: 'Connect Swiggy to list live tools' })
        return true
      }
      try {
        const callback = `${getPublicOrigin(request, env, true)}/api/mcp/oauth/callback/${serverName}`
        const client = await getConnectedClient(state.session, serverName, callback)
        const result = await client.listTools()
        json(response, 200, { mode: 'live', tools: result.tools })
      } catch (error) {
        const statusCode = error instanceof UnauthorizedError || error instanceof InvalidGrantError
          ? 401
          : error?.statusCode || 502
        if (statusCode === 401) {
          connection.tokens = undefined
          await closeConnection(connection)
        }
        json(response, statusCode, {
          mode: 'demo',
          tools: [],
          needsAuth: statusCode === 401,
          error: statusCode === 401 ? error.message : 'Unable to list Swiggy MCP tools',
        })
      }
      return true
    }

    if (request.method === 'POST' && url.pathname === '/api/mcp/tools/call') {
      const state = getSession(request)
      if (!state) {
        json(response, 401, { mode: 'demo', needsAuth: true, error: 'Start a Swiggy session to continue' })
        return true
      }

      try {
        const body = await readJson(request)
        const serverName = getServerName(body.server)
        const server = serverName && SERVERS[serverName]
        const tool = typeof body.tool === 'string' ? body.tool : ''
        if (!server || !server.tools.has(tool)) {
          json(response, 400, { mode: 'demo', error: 'This Swiggy MCP tool is not enabled in Swiggy Campus' })
          return true
        }
        const connection = connectionFor(state.session, serverName)
        if (!connection.tokens?.access_token) {
          json(response, 401, {
            mode: 'demo',
            needsAuth: true,
            error: `Connect Swiggy ${serverName === 'food' ? 'Food' : 'Dineout'} to use live discovery`,
          })
          return true
        }
        let args
        try {
          args = validateToolArguments(serverName, tool, body.arguments)
        } catch (error) {
          throw httpError(error instanceof Error ? error.message : 'Invalid Swiggy MCP tool arguments', 400)
        }
        const origin = getPublicOrigin(request, env, true)
        const callback = `${origin}/api/mcp/oauth/callback/${serverName}`
        const result = await callTool(state.session, serverName, tool, args, callback)
        json(response, 200, { mode: 'live', result })
      } catch (error) {
        const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 502
        json(response, statusCode, {
          mode: 'demo',
          needsAuth: Boolean(error?.needsAuth),
          error: error instanceof Error ? error.message : 'Swiggy MCP request failed',
        })
      }
      return true
    }

    return false
  }

  return async (request, response) => {
    try {
      return await handleRequest(request, response)
    } catch (error) {
      const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500
      json(response, statusCode, {
        error: error instanceof Error ? error.message : 'Swiggy MCP request could not be processed',
      })
      return true
    }
  }
}
