import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { MapPin, Search, ShoppingCart, TicketPercent, Utensils } from 'lucide-react'
import {
  buildFoodRestaurantSearchArguments,
  callMcpTool,
  getMcpStatus,
  parseFoodAddresses,
  parseFoodRestaurants,
  selectFoodAddress,
  takeMcpOAuthNotice,
  type FoodAddress,
  type FoodMenu,
  type FoodMenuItem,
  type FoodRestaurant,
  type McpStatus,
} from '../services/mcp'
import {
  buildPartyAddonSelections,
  buildPartyCartAddonUpdate,
  buildPartyFoodCartItem,
  buildPartyFoodCartItems,
  buildPartyMenuSearchArguments,
  applyPartyCartVariantFormats,
  comparePartyBudget,
  partyCartVariantSignature,
  parsePartyFoodCart,
  parsePartyFoodCoupons,
  parsePartyFoodMenuPage,
  parsePartyFoodMenuSearch,
  requiresPartyRestaurantSwitch,
  type FoodOptionId,
  type PartyFoodCart,
  type PartyFoodMenuItem,
  type PartyFoodVariantGroup,
} from '../services/partyFood'
import McpConnectionPanel from './McpConnectionPanel'

interface PartyFoodMcpOrderProps {
  guestCount: number
  budget: number
  occasion: string
  vegetarian: boolean
}

interface PendingRestaurantSwitch {
  cart: PartyFoodCart
  restaurant: FoodRestaurant
  item: PartyFoodMenuItem
  quantity: number
  selectedVariations: Array<{ groupId: FoodOptionId; variationId: FoodOptionId }>
  snapshot: string
}

interface VariantChoice {
  id: FoodOptionId
  name: string
  price?: number
  inStock?: number
  dependsOn?: { groupId: FoodOptionId; variationId: FoodOptionId }
}

interface VariantChoiceGroup {
  groupId: FoodOptionId
  name: string
  choices: VariantChoice[]
}

const EMPTY_STATUS: McpStatus = {
  mode: 'demo',
  foodAuthenticated: false,
  dineoutAuthenticated: false,
}

class PartyMcpRequestError extends Error {
  constructor(message: string, readonly needsAuth: boolean) {
    super(message)
  }
}

function idKey(value: FoodOptionId) {
  return `${typeof value}:${String(value)}`
}

function menuVariantGroups(item: PartyFoodMenuItem): VariantChoiceGroup[] {
  if (item.variantsV2) {
    return item.variantsV2.map((group: PartyFoodVariantGroup) => ({
      groupId: group.groupId,
      name: group.name,
      choices: group.variations.map(variation => ({
        id: variation.id,
        name: variation.name,
        price: variation.price,
        inStock: variation.inStock,
        dependsOn: variation.dependsOn,
      })),
    }))
  }
  if (!item.variations?.length) return []
  const groups = new Map<string, VariantChoiceGroup>()
  for (const variation of item.variations) {
    if (variation.groupId === undefined || variation.id === undefined) continue
    const key = idKey(variation.groupId)
    const group = groups.get(key) || {
      groupId: variation.groupId,
      name: 'Variant',
      choices: [],
    }
    group.choices.push({
      id: variation.id,
      name: variation.name || 'Option',
      price: variation.price,
      inStock: variation.inStock,
    })
    groups.set(key, group)
  }
  return [...groups.values()]
}

function menuItems(menu: FoodMenu): Array<{ category: string; item: FoodMenuItem }> {
  return menu.categories.flatMap(category => [
    ...(category.items || []).map(item => ({ category: category.title, item })),
    ...(category.subcategories || []).flatMap(subcategory =>
      (subcategory.items || []).map(item => ({
        category: `${category.title} · ${subcategory.title}`,
        item,
      }))
    ),
  ])
}

function cartSnapshot(cart: PartyFoodCart) {
  return JSON.stringify({
    restaurantId: cart.restaurant?.id || '',
    items: cart.items.map(item => ({
      id: item.menu_item_id,
      quantity: item.quantity,
      variantFormat: item.variantFormat,
      variants: item.variants,
      addons: item.addons,
    })),
  })
}

function selectedCartAddons(cart: PartyFoodCart) {
  return Object.fromEntries(cart.items.map((item, index) => {
    const selected = (item.addons || []).map(addon => ({
      groupId: addon.group_id,
      choiceId: addon.choice_id,
    }))
    const groups = Object.fromEntries(item.validAddons.map(group => [
      String(group.groupId),
      selected
        .filter(addon => String(addon.groupId) === String(group.groupId))
        .map(addon => addon.choiceId),
    ]))
    return [`${index}:${item.menu_item_id}`, groups]
  }))
}

function rupees(amount: number) {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`
}

export default function PartyFoodMcpOrder({
  guestCount,
  budget,
  occasion,
  vegetarian,
}: PartyFoodMcpOrderProps) {
  const [status, setStatus] = useState<McpStatus>(EMPTY_STATUS)
  const [query, setQuery] = useState('')
  const [addresses, setAddresses] = useState<FoodAddress[]>([])
  const [addressesLoaded, setAddressesLoaded] = useState(false)
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const [restaurants, setRestaurants] = useState<FoodRestaurant[]>([])
  const [restaurantsLive, setRestaurantsLive] = useState(false)
  const [selectedRestaurant, setSelectedRestaurant] = useState<FoodRestaurant | null>(null)
  const [menu, setMenu] = useState<FoodMenu | null>(null)
  const [menuPage, setMenuPage] = useState(1)
  const [menuHasMore, setMenuHasMore] = useState(false)
  const [customizationItem, setCustomizationItem] = useState<PartyFoodMenuItem | null>(null)
  const [customizationCandidates, setCustomizationCandidates] = useState<PartyFoodMenuItem[]>([])
  const [selectedVariations, setSelectedVariations] = useState<Record<string, string>>({})
  const [quantity, setQuantity] = useState(1)
  const [cart, setCart] = useState<PartyFoodCart | null>(null)
  const [cartLive, setCartLive] = useState(false)
  const [cartRefreshRequired, setCartRefreshRequired] = useState(false)
  const [variantFormats, setVariantFormats] = useState<Record<string, 'legacy' | 'variantsV2'>>({})
  const [addonSelections, setAddonSelections] = useState<Record<string, Record<string, FoodOptionId[]>>>({})
  const [coupons, setCoupons] = useState<Array<{ title?: string; coupons: ReturnType<typeof parsePartyFoodCoupons>[number]['coupons'] }>>([])
  const [pendingSwitch, setPendingSwitch] = useState<PendingRestaurantSwitch | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    const notice = takeMcpOAuthNotice()
    if (notice) setError(notice)
    getMcpStatus().then(value => {
      if (active) setStatus(value)
    })
    return () => { active = false }
  }, [])

  const selectedAddress = selectFoodAddress(addresses, selectedAddressId)
  const flatMenuItems = useMemo(() => menu ? menuItems(menu) : [], [menu])
  const variantGroups = useMemo(
    () => customizationItem ? menuVariantGroups(customizationItem) : [],
    [customizationItem],
  )
  const hasUnusableVariantData = Boolean(
    customizationItem &&
    (
      customizationItem.hasVariants === true ||
      Boolean(customizationItem.variations?.length) ||
      Boolean(customizationItem.variantsV2?.length)
    ) &&
    variantGroups.length === 0,
  )
  const budgetComparison = comparePartyBudget(budget, cart?.pricing?.toPay)
  const liveCartTotal = cart?.pricing?.toPay

  const clearLiveData = () => {
    setAddresses([])
    setAddressesLoaded(false)
    setSelectedAddressId('')
    setRestaurants([])
    setRestaurantsLive(false)
    setSelectedRestaurant(null)
    setMenu(null)
    setCustomizationItem(null)
    setCustomizationCandidates([])
    setCart(null)
    setCartLive(false)
    setCartRefreshRequired(false)
    setVariantFormats({})
    setAddonSelections({})
    setCoupons([])
    setPendingSwitch(null)
  }

  const handleAuthRequired = async () => {
    clearLiveData()
    setStatus(await getMcpStatus())
    setError('Swiggy Food authorization expired. Reconnect before continuing with live party ordering.')
  }

  const callLiveTool = async (tool: string, args: Record<string, unknown>, fallback: string) => {
    const response = await callMcpTool('food', tool, args)
    if (response.mode !== 'live') {
      if (response.needsAuth) await handleAuthRequired()
      throw new PartyMcpRequestError(response.error || fallback, response.needsAuth === true)
    }
    return response.result
  }

  const loadAddresses = async () => {
    if (!status.foodAuthenticated || busy) {
      if (!status.foodAuthenticated) setError('Connect Swiggy Food before loading saved delivery addresses.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await callLiveTool('get_addresses', {}, 'Unable to retrieve saved Swiggy Food addresses.')
      const page = parseFoodAddresses(result)
      setAddresses(page.addresses)
      setAddressesLoaded(true)
      setSelectedAddressId('')
      if (page.addresses.length === 0) {
        setError('No saved Swiggy Food delivery addresses were returned. Add an address to your Swiggy account and reload.')
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to retrieve saved Swiggy Food addresses.')
    } finally {
      setBusy(false)
    }
  }

  const selectAddress = (addressId: string) => {
    setSelectedAddressId(addressId)
    setRestaurants([])
    setRestaurantsLive(false)
    setSelectedRestaurant(null)
    setMenu(null)
    setCustomizationItem(null)
    setCustomizationCandidates([])
    setCart(null)
    setCartLive(false)
    setCartRefreshRequired(false)
    setVariantFormats({})
    setAddonSelections({})
    setCoupons([])
    setPendingSwitch(null)
    setError('')
    setMessage('')
  }

  const searchRestaurants = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (!status.foodAuthenticated) {
      setError('Connect Swiggy Food before requesting live party restaurant results.')
      return
    }
    if (!selectedAddress) {
      setError('Load and explicitly select a saved delivery address before searching.')
      return
    }
    if (!query.trim()) {
      setError('Enter a cuisine or restaurant preference to search.')
      return
    }

    setBusy(true)
    setError('')
    setMessage('')
    setRestaurants([])
    setRestaurantsLive(false)
    setSelectedRestaurant(null)
    setMenu(null)
    setCustomizationItem(null)
    setCustomizationCandidates([])
    try {
      const result = await callLiveTool(
        'search_restaurants',
        buildFoodRestaurantSearchArguments(query, selectedAddress.id),
        'Swiggy Food did not return live restaurant results.',
      )
      setRestaurants(parseFoodRestaurants(result))
      setRestaurantsLive(true)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to search live Swiggy Food restaurants.')
    } finally {
      setBusy(false)
    }
  }

  const loadRestaurantMenu = async (restaurant: FoodRestaurant, page: number, append: boolean) => {
    if (!restaurant.id || !selectedAddress || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await callLiveTool(
        'get_restaurant_menu',
        { restaurantId: restaurant.id, addressId: selectedAddress.id, page, pageSize: 8 },
        'Swiggy Food did not return this live restaurant menu.',
      )
      const parsed = parsePartyFoodMenuPage(result)
      setMenu(current => append && current
        ? { ...parsed.menu, categories: [...current.categories, ...parsed.menu.categories] }
        : parsed.menu)
      setMenuPage(parsed.page)
      setMenuHasMore(parsed.hasMore)
      setSelectedRestaurant(restaurant)
      setCustomizationItem(null)
      setCustomizationCandidates([])
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load this live Swiggy Food menu.')
    } finally {
      setBusy(false)
    }
  }

  const chooseRestaurant = (restaurant: FoodRestaurant) => {
    setMenu(null)
    setSelectedRestaurant(restaurant)
    setMenuPage(1)
    setMenuHasMore(false)
    setCustomizationItem(null)
    setCustomizationCandidates([])
    void loadRestaurantMenu(restaurant, 1, false)
  }

  const chooseCustomizationItem = (item: PartyFoodMenuItem) => {
    setCustomizationItem(item)
    setCustomizationCandidates([])
    setSelectedVariations({})
    setQuantity(1)
  }

  const searchMenuItem = async (item: FoodMenuItem) => {
    if (!selectedRestaurant?.id || !selectedAddress || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    setCustomizationItem(null)
    setCustomizationCandidates([])
    setSelectedVariations({})
    try {
      const args = buildPartyMenuSearchArguments(
        item.name,
        selectedAddress.id,
        selectedRestaurant.id,
        vegetarian,
      )
      const result = await callLiveTool('search_menu', args, 'Swiggy Food did not return live menu details.')
      const parsed = parsePartyFoodMenuSearch(result)
      const candidates = parsed.items.filter(candidate =>
        (!candidate.restaurantId || candidate.restaurantId === selectedRestaurant.id) &&
        candidate.menuItemId &&
        candidate.inStock !== 0
      )
      const exact = candidates.find(candidate => candidate.name.trim().toLowerCase() === item.name.trim().toLowerCase())
      if (exact) {
        chooseCustomizationItem(exact)
      } else if (candidates.length > 0) {
        setCustomizationCandidates(candidates)
        setError('Choose the matching live menu item returned by Swiggy before customizing it.')
      } else {
        setError('Swiggy did not return an available menu item with an ID for this dish.')
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load live menu customizations.')
    } finally {
      setBusy(false)
    }
  }

  const currentCart = async (addressId: string, restaurantName?: string) => {
    const result = await callLiveTool('get_food_cart', {
      addressId,
      ...(restaurantName ? { restaurantName } : {}),
    }, 'Unable to verify the current Swiggy Food cart.')
    return applyPartyCartVariantFormats(parsePartyFoodCart(result), variantFormats)
  }

  const updateLiveCart = async (
    restaurant: FoodRestaurant,
    addressId: string,
    items: ReturnType<typeof buildPartyFoodCartItems>,
  ) => {
    if (!restaurant.id) throw new Error('The selected live restaurant did not include a restaurant ID.')
    const nextVariantFormats = { ...variantFormats }
    for (const item of items) {
      if (item.variants?.length) nextVariantFormats[partyCartVariantSignature(item)] = 'legacy'
      if (item.variantsV2?.length) nextVariantFormats[partyCartVariantSignature(item)] = 'variantsV2'
    }
    setVariantFormats(nextVariantFormats)
    try {
      await callLiveTool('update_food_cart', {
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        addressId,
        cartItems: items,
      }, 'Swiggy could not confirm the cart update.')
    } catch (requestError) {
      if (!(requestError instanceof PartyMcpRequestError && requestError.needsAuth)) {
        setCartRefreshRequired(true)
      }
      throw new Error(
        `${requestError instanceof Error ? requestError.message : 'Swiggy could not confirm the cart update.'} Refresh the live cart before trying another change.`,
      )
    }

    try {
      const refreshed = applyPartyCartVariantFormats(
        await currentCart(addressId, restaurant.name),
        nextVariantFormats,
      )
      setCart(refreshed)
      setCartLive(true)
      setCartRefreshRequired(false)
      setCoupons([])
      setAddonSelections(selectedCartAddons(refreshed))
      setMessage('Live Swiggy Food cart updated and refreshed. No order has been placed.')
    } catch (requestError) {
      if (!(requestError instanceof PartyMcpRequestError && requestError.needsAuth)) {
        setCartRefreshRequired(true)
      }
      throw new Error('The cart update may have reached Swiggy, but the follow-up cart check failed. Do not retry yet; refresh the live cart first.')
    }
  }

  const addConfiguredItem = async () => {
    if (!customizationItem || !selectedRestaurant?.id || !selectedAddress || busy || cartRefreshRequired) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const selected = variantGroups.flatMap(group => {
        const selectedKey = selectedVariations[String(group.groupId)]
        const option = group.choices.find(choice => idKey(choice.id) === selectedKey)
        return option ? [{ groupId: group.groupId, variationId: option.id }] : []
      })
      const newItem = buildPartyFoodCartItem(customizationItem, quantity, selected)
      const existingCart = await currentCart(selectedAddress.id)
      setCart(existingCart)
      setCartLive(true)
      setAddonSelections(selectedCartAddons(existingCart))
      if (requiresPartyRestaurantSwitch(existingCart, selectedRestaurant.id)) {
        setPendingSwitch({
          cart: existingCart,
          restaurant: selectedRestaurant,
          item: customizationItem,
          quantity,
          selectedVariations: selected,
          snapshot: cartSnapshot(existingCart),
        })
        return
      }
      const cartItems = buildPartyFoodCartItems(existingCart, selectedRestaurant.id, newItem)
      await updateLiveCart(selectedRestaurant, selectedAddress.id, cartItems)
      setCustomizationItem(null)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update the live Swiggy Food cart.')
    } finally {
      setBusy(false)
    }
  }

  const confirmRestaurantSwitch = async () => {
    if (!pendingSwitch || !selectedAddress || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const latestCart = await currentCart(selectedAddress.id)
      setCart(latestCart)
      setCartLive(true)
      setAddonSelections(selectedCartAddons(latestCart))
      if (cartSnapshot(latestCart) !== pendingSwitch.snapshot) {
        setPendingSwitch({ ...pendingSwitch, cart: latestCart, snapshot: cartSnapshot(latestCart) })
        setError('The live cart changed while you were reviewing it. Review the current items and confirm the replacement again.')
        return
      }
      const newItem = buildPartyFoodCartItem(
        pendingSwitch.item,
        pendingSwitch.quantity,
        pendingSwitch.selectedVariations,
      )
      const cartItems = buildPartyFoodCartItems(
        latestCart,
        pendingSwitch.restaurant.id || '',
        newItem,
        true,
      )
      await updateLiveCart(pendingSwitch.restaurant, selectedAddress.id, cartItems)
      setPendingSwitch(null)
      setCustomizationItem(null)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to replace the live cart.')
    } finally {
      setBusy(false)
    }
  }

  const refreshLiveCart = async () => {
    if (!selectedAddress || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const refreshed = await currentCart(selectedAddress.id, cart?.restaurant?.name)
      setCart(refreshed)
      setCartLive(true)
      setAddonSelections(selectedCartAddons(refreshed))
      setCartRefreshRequired(false)
      setMessage('Live Swiggy Food cart refreshed.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to refresh the live Swiggy Food cart.')
    } finally {
      setBusy(false)
    }
  }

  const toggleAddon = (itemIndex: number, groupId: FoodOptionId, choiceId: FoodOptionId) => {
    const itemKey = `${itemIndex}:${cart?.items[itemIndex]?.menu_item_id || ''}`
    const groupKey = String(groupId)
    setAddonSelections(current => {
      const groups = current[itemKey] || {}
      const selected = groups[groupKey] || []
      const next = selected.some(id => idKey(id) === idKey(choiceId))
        ? selected.filter(id => idKey(id) !== idKey(choiceId))
        : [...selected, choiceId]
      return { ...current, [itemKey]: { ...groups, [groupKey]: next } }
    })
  }

  const applyCartAddons = async (itemIndex: number) => {
    if (!cart || !selectedAddress || !cart.restaurant?.id || busy || cartRefreshRequired) return
    const cartRestaurant: FoodRestaurant = {
      id: cart.restaurant.id,
      name: cart.restaurant.name || 'Current Swiggy restaurant',
      cuisines: [],
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const refreshed = await currentCart(selectedAddress.id, cartRestaurant.name)
      const target = refreshed.items[itemIndex]
      if (
        refreshed.restaurant?.id !== cartRestaurant.id ||
        !target ||
        target.menu_item_id !== cart.items[itemIndex]?.menu_item_id
      ) {
        setCart(refreshed)
        setCartLive(true)
        setAddonSelections(selectedCartAddons(refreshed))
        throw new Error('The cart changed. Review the refreshed cart before updating add-ons.')
      }
      const itemKey = `${itemIndex}:${target.menu_item_id}`
      const selections = buildPartyAddonSelections(
        target.validAddons,
        addonSelections[itemKey] || {},
      )
      const cartItems = buildPartyCartAddonUpdate(refreshed, itemIndex, selections)
      await updateLiveCart(cartRestaurant, selectedAddress.id, cartItems)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update live cart add-ons.')
    } finally {
      setBusy(false)
    }
  }

  const fetchCoupons = async () => {
    const restaurantId = cart?.restaurant?.id
    if (!selectedAddress || !restaurantId || !cart?.items.length || busy || cartRefreshRequired) {
      setError('Add live items to a single-restaurant cart before fetching coupons.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await callLiveTool('fetch_food_coupons', {
        restaurantId,
        addressId: selectedAddress.id,
      }, 'Unable to retrieve live Food coupons.')
      setCoupons(parsePartyFoodCoupons(result))
      setMessage('Available offers are the live coupons returned for this cart (COD-compatible).')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to retrieve live Food coupons.')
    } finally {
      setBusy(false)
    }
  }

  const applyCoupon = async (couponCode: string) => {
    if (!cart || !cart.items.length || !selectedAddress || busy || cartRefreshRequired) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await callLiveTool('apply_food_coupon', {
        couponCode,
        addressId: selectedAddress.id,
        ...(cart.cartId ? { cartId: cart.cartId } : {}),
      }, 'Swiggy could not confirm the coupon application.')
      try {
        const refreshed = await currentCart(selectedAddress.id, cart.restaurant?.name)
        setCart(refreshed)
        setCartLive(true)
        setAddonSelections(selectedCartAddons(refreshed))
        setCartRefreshRequired(false)
        setMessage(
          refreshed.offers?.couponDiscount && refreshed.offers.couponDiscount > 0
            ? `Swiggy applied ${refreshed.offers.couponApplied || 'the selected coupon'} with a ${rupees(refreshed.offers.couponDiscount)} discount.`
            : 'Swiggy returned the updated cart; no positive coupon discount was confirmed.',
        )
      } catch (requestError) {
        if (!(requestError instanceof PartyMcpRequestError && requestError.needsAuth)) {
          setCartRefreshRequired(true)
        }
        throw new PartyMcpRequestError(
          'The coupon request may have reached Swiggy, but the follow-up cart check failed. Do not reapply it until you refresh the live cart.',
          requestError instanceof PartyMcpRequestError && requestError.needsAuth,
        )
      }
    } catch (requestError) {
      if (!(requestError instanceof PartyMcpRequestError && requestError.needsAuth)) {
        setCartRefreshRequired(true)
      }
      setError(requestError instanceof Error ? requestError.message : 'Unable to apply the selected coupon.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-4 rounded-3xl border border-brand-border bg-brand-soft/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-brand">Live Swiggy Food</span>
            {restaurantsLive && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">Live restaurant results</span>}
            {cartLive && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">Live cart</span>}
          </div>
          <h2 className="mt-1 text-lg font-extrabold text-ink">Build a party cart from live menus</h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Your existing party packs and planner remain a separate demo catalogue. Live discovery uses your query and selected address; guest count, budget, occasion, and dietary preference remain visible as party context.
          </p>
        </div>
      </div>

      <McpConnectionPanel
        server="food"
        authenticated={status.foodAuthenticated}
        error={status.error}
      />

      <div className="rounded-2xl border border-line bg-white p-3 text-xs text-ink-secondary">
        <span className="font-bold text-ink">Party context:</span> {guestCount}+ guests · {budget > 0 ? `Budget ${rupees(budget)}` : 'Any budget'} · {occasion} · {vegetarian ? 'Vegetarian-only menu search' : 'No dietary filter'}
      </div>

      {!addressesLoaded ? (
        <button
          type="button"
          disabled={busy || !status.foodAuthenticated}
          onClick={() => void loadAddresses()}
          className="btn-secondary !min-h-[38px] !px-4 !text-xs"
        >
          {busy ? 'Loading…' : 'Load saved delivery addresses'}
        </button>
      ) : (
        <fieldset className="space-y-2 rounded-2xl border border-line bg-white p-3">
          <legend className="px-1 text-sm font-extrabold text-ink">Choose a saved delivery address</legend>
          {addresses.length === 0 ? (
            <p className="text-sm text-ink-secondary">No saved addresses were returned. Add one to Swiggy and reload.</p>
          ) : addresses.map(address => (
            <label
              key={address.id}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${
                selectedAddressId === address.id ? 'border-brand bg-brand/5' : 'border-line hover:border-brand/40'
              }`}
            >
              <input
                type="radio"
                name="party-food-address"
                value={address.id}
                checked={selectedAddressId === address.id}
                onChange={() => selectAddress(address.id)}
                className="mt-1 accent-brand"
              />
              <span className="min-w-0">
                <span className="block text-xs font-bold text-ink">{address.addressCategory || address.addressTag || 'Saved address'}</span>
                <span className="mt-0.5 block text-sm text-ink-secondary">{address.addressLine}</span>
              </span>
            </label>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadAddresses()}
            className="text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
          >
            Reload addresses
          </button>
        </fieldset>
      )}

      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={searchRestaurants}>
        <label className="sr-only" htmlFor="party-food-query">Cuisine or restaurant preference</label>
        <input
          id="party-food-query"
          className="field min-w-0 flex-1"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Cuisine or restaurant, e.g. pizza, biryani"
          maxLength={256}
        />
        <button
          type="submit"
          disabled={busy || !query.trim() || !selectedAddress}
          className="btn-primary !min-h-[42px] !px-4 !text-sm"
        >
          <Search size={15} className="mr-1.5 inline" />
          {busy ? 'Loading…' : 'Search live'}
        </button>
      </form>

      {selectedAddress && (
        <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <MapPin size={13} /> Searching near {selectedAddress.addressCategory || selectedAddress.addressTag || 'your selected saved address'}.
        </p>
      )}

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}
      {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{message}</p>}

      {restaurantsLive && restaurants.length === 0 && (
        <p className="rounded-xl border border-line bg-white px-3 py-3 text-sm text-ink-secondary">No live restaurants matched this query. No demo restaurants are shown in this live result area.</p>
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
                  <span className={isOpen ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                    {restaurant.availabilityStatus || 'Availability not returned'}
                  </span>
                </div>
                {isOpen && restaurant.id ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => chooseRestaurant(restaurant)}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
                  >
                    <Utensils size={14} /> Load live menu
                  </button>
                ) : (
                  <p className="mt-3 text-xs text-ink-muted">
                    {isOpen ? 'Swiggy did not return a restaurant ID.' : 'Not recommended for ordering: Swiggy did not mark this restaurant OPEN.'}
                  </p>
                )}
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
            <span className="text-[11px] text-ink-muted">Items and IDs are from Swiggy; review each item before adding.</span>
          </div>
          {flatMenuItems.length === 0 ? (
            <p className="mt-3 text-sm text-ink-secondary">Swiggy returned no menu items on this page.</p>
          ) : (
            <div className="mt-3 divide-y divide-line">
              {flatMenuItems.map(({ category, item }) => (
                <div key={`${category}:${item.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-sm font-bold text-ink">{item.name}</p>
                    <p className="text-xs text-ink-muted">{category}{item.description ? ` · ${item.description}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {item.isVeg !== undefined && <span className={item.isVeg ? 'text-emerald-700' : 'text-red-700'}>{item.isVeg ? 'Veg' : 'Non-veg'}</span>}
                    {item.price !== undefined && <strong className="text-ink">{rupees(item.price)}</strong>}
                    {item.inStock === 0 && <span className="text-amber-700">Out of stock</span>}
                    {item.inStock !== undefined && item.inStock > 0 && <span className="text-emerald-700">In stock</span>}
                    {item.inStock !== 0 && (
                      <button
                        type="button"
                        disabled={busy || cartRefreshRequired || item.inStock === 0}
                        onClick={() => void searchMenuItem(item)}
                        className="font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
                      >
                        Customize
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {menuHasMore && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void loadRestaurantMenu(selectedRestaurant, menuPage + 1, true)}
              className="mt-3 text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
            >
              {busy ? 'Loading…' : 'Load more live menu categories'}
            </button>
          )}
        </section>
      )}

      {customizationCandidates.length > 0 && (
        <section className="rounded-2xl border border-line bg-white p-4">
          <h3 className="font-extrabold text-ink">Choose a live menu match</h3>
          <div className="mt-2 space-y-2">
            {customizationCandidates.map((item, index) => (
              <button
                key={item.menuItemId || `${item.name}-${index}`}
                type="button"
                onClick={() => chooseCustomizationItem(item)}
                className="flex w-full items-center justify-between rounded-xl border border-line p-3 text-left hover:border-brand"
              >
                <span>
                  <span className="block text-sm font-bold text-ink">{item.name}</span>
                  <span className="text-xs text-ink-muted">{item.price !== undefined ? rupees(item.price) : 'Price not returned'}</span>
                </span>
                <span className="text-xs font-extrabold text-brand">Select</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {customizationItem && (
        <section className="rounded-2xl border border-brand-border bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand">Live item customization</span>
              <h3 className="mt-1 font-extrabold text-ink">{customizationItem.name}</h3>
              <p className="text-xs text-ink-secondary">
                {customizationItem.price !== undefined ? `Menu price ${rupees(customizationItem.price)}` : 'Menu price not returned'} · ID from Swiggy
              </p>
            </div>
            <button type="button" onClick={() => setCustomizationItem(null)} className="text-xs font-bold text-ink-muted hover:text-ink">Cancel</button>
          </div>

          {hasUnusableVariantData && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Swiggy indicates variants exist but did not return their IDs. This item cannot be added safely.</p>
          )}
          {variantGroups.map(group => (
            <label key={String(group.groupId)} className="mt-3 block text-sm font-bold text-ink">
              {group.name}
              <select
                aria-label={group.name}
                value={selectedVariations[String(group.groupId)] || ''}
                onChange={event => {
                  const choiceKey = event.target.value
                  setSelectedVariations(current => ({ ...current, [String(group.groupId)]: choiceKey }))
                }}
                className="field"
              >
                <option value="">Choose an option</option>
                {group.choices.map(choice => {
                  const dependencyGroup = choice.dependsOn
                    ? variantGroups.find(other => other.groupId === choice.dependsOn?.groupId)
                    : undefined
                  const dependencyKey = choice.dependsOn
                    ? selectedVariations[String(choice.dependsOn.groupId)]
                    : undefined
                  const dependencyChoice = dependencyGroup?.choices.find(option => idKey(option.id) === dependencyKey)
                  const unavailableDependency = Boolean(choice.dependsOn && dependencyChoice?.id !== choice.dependsOn?.variationId)
                  return (
                    <option
                      key={idKey(choice.id)}
                      value={idKey(choice.id)}
                      disabled={choice.inStock === 0 || unavailableDependency}
                    >
                      {choice.name}{choice.price !== undefined ? ` · ${rupees(choice.price)}` : ''}{choice.inStock === 0 ? ' · Out of stock' : ''}
                    </option>
                  )
                })}
              </select>
            </label>
          ))}
          {customizationItem.hasVariants && customizationItem.variations === undefined && customizationItem.variantsV2 === undefined && (
            <p className="mt-3 text-xs text-amber-800">Variant details were not returned. The item will not be added with guessed options.</p>
          )}
          {customizationItem.hasAddons && (
            <p className="mt-3 text-xs text-ink-secondary">
              Add-ons are offered only after Swiggy validates them for your selected variant and returns them in the live cart.
            </p>
          )}

          <label className="mt-3 block max-w-40 text-sm font-bold text-ink">
            Quantity
            <input
              type="number"
              min={1}
              max={99}
              value={quantity}
              onChange={event => setQuantity(Math.max(1, Math.min(99, Number(event.target.value) || 1)))}
              className="field"
            />
          </label>
          <button
            type="button"
            disabled={busy || cartRefreshRequired || hasUnusableVariantData}
            onClick={() => void addConfiguredItem()}
            className="btn-primary mt-4 !min-h-[40px]"
          >
            <ShoppingCart size={15} className="mr-1.5 inline" />
            {busy ? 'Updating…' : 'Add selected item to live cart'}
          </button>
        </section>
      )}

      {pendingSwitch && (
        <section role="alertdialog" aria-label="Confirm restaurant switch" className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <h3 className="font-extrabold text-amber-950">Replace the existing Swiggy Food cart?</h3>
          <p className="mt-1 text-sm text-amber-900">
            Swiggy supports one restaurant per cart. Continuing will replace the current cart from {pendingSwitch.cart.restaurant?.name || 'an unverified restaurant'} with {pendingSwitch.restaurant.name}.
          </p>
          <ul className="mt-2 list-disc pl-5 text-xs text-amber-900">
            {pendingSwitch.cart.items.map((item, index) => (
              <li key={`${item.menu_item_id}-${index}`}>{item.quantity} × {item.name}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void confirmRestaurantSwitch()} className="btn-primary !min-h-[38px] !text-xs">
              {busy ? 'Checking cart…' : 'Confirm replacement'}
            </button>
            <button type="button" disabled={busy} onClick={() => setPendingSwitch(null)} className="btn-secondary !min-h-[38px] !text-xs">
              Keep current cart
            </button>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand">Checkout preparation</span>
            <h3 className="mt-1 font-extrabold text-ink">Review your live Swiggy Food cart</h3>
          </div>
          {selectedAddress && (
            <button type="button" disabled={busy} onClick={() => void refreshLiveCart()} className="text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50">
              {busy ? 'Refreshing…' : cartRefreshRequired ? 'Refresh live cart before continuing' : 'Refresh live cart'}
            </button>
          )}
        </div>
        {!cartLive || !cart ? (
          <p className="mt-2 text-sm text-ink-secondary">No live cart has been loaded yet. Demo party packs above do not represent a Swiggy cart.</p>
        ) : cart.items.length === 0 ? (
          <p className="mt-2 text-sm text-ink-secondary">The live Swiggy Food cart is empty.</p>
        ) : (
          <>
            <div className="mt-3 divide-y divide-line">
              {cart.items.map((item, index) => {
                const itemKey = `${index}:${item.menu_item_id}`
                const currentAddons = addonSelections[itemKey] || {}
                return (
                  <div key={`${item.menu_item_id}-${index}`} className="py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-ink">{item.quantity} × {item.name}</p>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          {[...(item.variants || []), ...(item.addons || [])].map(option => option.name).filter(Boolean).join(' · ') || 'No customizations returned'}
                        </p>
                      </div>
                      {(item.total ?? item.finalPrice ?? item.subtotal) !== undefined && (
                        <strong className="text-sm text-ink">{rupees(item.total ?? item.finalPrice ?? item.subtotal ?? 0)}</strong>
                      )}
                      {item.inStock === false && <span className="text-xs font-bold text-amber-700">Unavailable</span>}
                    </div>
                    {item.validAddons.length > 0 && (
                      <div className="mt-2 space-y-2 rounded-xl bg-canvas p-3">
                        <p className="text-xs font-extrabold text-ink">Live valid add-ons for this variant</p>
                        {item.validAddons.map(group => {
                          const selectedIds = currentAddons[String(group.groupId)] || []
                          return (
                            <fieldset key={String(group.groupId)} className="space-y-1">
                              <legend className="text-xs font-bold text-ink-secondary">
                                {group.groupName} · choose {group.minAddons || 0}–{group.maxAddons && group.maxAddons > 0 ? group.maxAddons : 'any'}
                              </legend>
                              {group.choices.map(choice => (
                                <label key={idKey(choice.id)} className="flex items-center justify-between gap-2 text-xs text-ink">
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={selectedIds.some(id => idKey(id) === idKey(choice.id))}
                                      onChange={() => toggleAddon(index, group.groupId, choice.id)}
                                      disabled={busy || cartRefreshRequired}
                                      className="accent-brand"
                                    />
                                    {choice.name}
                                  </span>
                                  <span>{rupees(choice.price)}</span>
                                </label>
                              ))}
                            </fieldset>
                          )
                        })}
                        <button
                          type="button"
                          disabled={busy || cartRefreshRequired || !cart.restaurant?.id}
                          onClick={() => void applyCartAddons(index)}
                          className="text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
                        >
                          Apply selected add-ons
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="mt-2 space-y-1.5 border-t border-line pt-3 text-sm">
              {cart.pricing?.itemTotal !== undefined && <p className="flex justify-between"><span>Items subtotal</span><strong>{rupees(cart.pricing.itemTotal)}</strong></p>}
              {cart.offers?.couponDiscount !== undefined && cart.offers.couponDiscount > 0 && <p className="flex justify-between text-emerald-800"><span>Coupon discount{cart.offers.couponApplied ? ` · ${cart.offers.couponApplied}` : ''}</span><strong>−{rupees(cart.offers.couponDiscount)}</strong></p>}
              {cart.pricing?.deliveryCharge !== undefined && <p className="flex justify-between"><span>Delivery charge</span><strong>{rupees(cart.pricing.deliveryCharge)}</strong></p>}
              {cart.pricing?.taxesAndCharges !== undefined && <p className="flex justify-between"><span>Taxes and charges</span><strong>{rupees(cart.pricing.taxesAndCharges)}</strong></p>}
              {liveCartTotal !== undefined && <p className="flex justify-between border-t border-line pt-2 font-extrabold text-ink"><span>Live cart total</span><strong>{rupees(liveCartTotal)}</strong></p>}
              {budget > 0 && budgetComparison.remaining !== undefined && (
                <p className={`flex justify-between text-xs font-bold ${budgetComparison.overBudget ? 'text-red-700' : 'text-emerald-700'}`}>
                  <span>{budgetComparison.overBudget ? 'Over party budget' : 'Budget remaining'}</span>
                  <strong>{rupees(Math.abs(budgetComparison.remaining))}</strong>
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={busy || cartRefreshRequired || !cart.restaurant?.id}
              onClick={() => void fetchCoupons()}
              className="btn-secondary mt-3 !min-h-[38px] !text-xs"
            >
              <TicketPercent size={14} className="mr-1.5 inline" /> Fetch live COD-compatible coupons
            </button>

            {coupons.length > 0 && (
              <div className="mt-3 space-y-2">
                {coupons.flatMap(section => section.coupons.map((coupon, index) => (
                  <div key={`${coupon.id || coupon.title}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas p-3">
                    <span>
                      <strong className="block text-sm text-ink">{coupon.title || coupon.id || 'Swiggy coupon'}</strong>
                      <span className="text-xs text-ink-secondary">{coupon.subtitle || coupon.description || coupon.id}</span>
                    </span>
                    {coupon.applicable && coupon.id ? (
                      <button
                        type="button"
                        disabled={busy || cartRefreshRequired}
                        onClick={() => void applyCoupon(coupon.id!)}
                        className="text-xs font-extrabold text-brand hover:text-brand-dark disabled:opacity-50"
                      >
                        Apply coupon
                      </button>
                    ) : <span className="text-xs font-bold text-ink-muted">Not applicable</span>}
                  </div>
                )))}
              </div>
            )}
          </>
        )}
        <p className="mt-3 rounded-xl bg-canvas px-3 py-2 text-xs text-ink-secondary">
          Review only: no order will be placed and no payment will be initiated. This prototype does not call <code>place_food_order</code>. Existing static party packs and Split Bill remain demo features.
        </p>
      </section>
    </section>
  )
}
