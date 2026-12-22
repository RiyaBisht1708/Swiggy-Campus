import { parseFoodMenu, type FoodMenu, type FoodMenuItem } from './mcp'

export type FoodOptionId = string | number

export interface PartyFoodVariantOption {
  id?: FoodOptionId
  groupId?: FoodOptionId
  name?: string
  price?: number
  isVeg?: boolean
  inStock?: number
  default?: number
}

export interface PartyFoodVariantGroup {
  groupId: FoodOptionId
  name: string
  variations: Array<{
    id: FoodOptionId
    name: string
    price?: number
    inStock?: number
    default?: number
    dependsOn?: { groupId: FoodOptionId; variationId: FoodOptionId }
  }>
}

export interface PartyFoodAddonGroup {
  groupId: FoodOptionId
  groupName: string
  minAddons?: number
  maxAddons?: number
  choices: Array<{ id: FoodOptionId; name: string; price: number }>
}

export interface PartyFoodMenuItem {
  menuItemId?: string
  restaurantId?: string
  restaurantName?: string
  name: string
  price?: number
  inStock?: number
  isVeg?: boolean
  imageUrl?: string
  hasVariants?: boolean
  hasAddons?: boolean
  priceModel?: 'additive' | 'combination'
  variations?: PartyFoodVariantOption[]
  variantsV2?: PartyFoodVariantGroup[]
  addons?: PartyFoodAddonGroup[]
}

export interface PartyFoodMenuSearchResult {
  items: PartyFoodMenuItem[]
  query?: string
  totalItems?: number
  hasMore?: boolean
  nextOffset?: number
}

export interface PartyFoodMenuPage {
  menu: FoodMenu
  page: number
  hasMore: boolean
}

export interface PartyFoodSelection {
  group_id: FoodOptionId
  variation_id: FoodOptionId
  name?: string
  price?: number
}

export interface PartyFoodAddonSelection {
  choice_id: FoodOptionId
  group_id: FoodOptionId
  name?: string
  price?: number
}

export interface PartyFoodCartItemInput {
  menu_item_id: string
  quantity: number
  variants?: PartyFoodSelection[]
  variantsV2?: PartyFoodSelection[]
  addons?: PartyFoodAddonSelection[]
}

export interface PartyFoodCartItem extends PartyFoodCartItemInput {
  name: string
  subtotal?: number
  total?: number
  finalPrice?: number
  inStock?: boolean
  variantFormat?: 'legacy' | 'variantsV2' | 'unknown'
  validAddons: PartyFoodAddonGroup[]
}

export interface PartyFoodCart {
  cartId?: string
  restaurant?: { id?: string; name?: string } | null
  items: PartyFoodCartItem[]
  pricing?: {
    itemTotal?: number
    deliveryCharge?: number
    deliveryChargeStrikeoff?: number
    taxesAndCharges?: number
    toPay?: number
  }
  offers?: { couponApplied?: string | null; couponDiscount?: number; freeDeliveryApplied?: boolean }
}

export interface PartyFoodCoupon {
  id?: string
  applicable?: boolean
  title?: string
  subtitle?: string
  description?: string
}

export interface PartyFoodCouponSection {
  title?: string
  coupons: PartyFoodCoupon[]
}

type RecordValue = Record<string, unknown>

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function unwrap(value: unknown, expectedField: string): RecordValue {
  if (!isRecord(value)) throw new Error('Swiggy returned an invalid Food response')
  let current = value
  for (let depth = 0; depth < 2 && !Array.isArray(current[expectedField]) && isRecord(current.data); depth += 1) {
    current = current.data
  }
  return current
}

function optionalId(value: unknown, field: string): FoodOptionId | undefined {
  if (value === undefined || value === null) return undefined
  if (
    (typeof value !== 'string' || !value.trim()) &&
    (typeof value !== 'number' || !Number.isFinite(value))
  ) {
    throw new Error(`Swiggy returned an invalid ${field}`)
  }
  return value as FoodOptionId
}

function optionalText(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new Error(`Swiggy returned an invalid ${field}`)
  return value
}

function optionalPrice(value: unknown, field: string): number | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Swiggy returned an invalid ${field}`)
  }
  return value
}

function parseLegacyVariation(value: unknown): PartyFoodVariantOption {
  if (!isRecord(value)) throw new Error('Swiggy returned an invalid legacy menu variation')
  if (value.isVeg !== undefined && typeof value.isVeg !== 'boolean') {
    throw new Error('Swiggy returned an invalid variant dietary flag')
  }
  if (value.inStock !== undefined && typeof value.inStock !== 'number') {
    throw new Error('Swiggy returned an invalid variant stock value')
  }
  if (value.default !== undefined && typeof value.default !== 'number') {
    throw new Error('Swiggy returned an invalid variant default')
  }
  return {
    id: optionalId(value.id, 'variation ID'),
    groupId: optionalId(value.groupId, 'variation group ID'),
    name: optionalText(value.name, 'variation name'),
    price: optionalPrice(value.price, 'variation price'),
    isVeg: value.isVeg,
    inStock: value.inStock as number | undefined,
    default: value.default as number | undefined,
  }
}

function parseVariantsV2Group(value: unknown): PartyFoodVariantGroup {
  if (
    !isRecord(value) ||
    typeof value.name !== 'string' ||
    !Array.isArray(value.variations)
  ) {
    throw new Error('Swiggy returned an invalid variantsV2 group')
  }
  const groupId = optionalId(value.groupId, 'variant group ID')
  if (groupId === undefined) throw new Error('Swiggy returned a variant group without an ID')
  return {
    groupId,
    name: value.name,
    variations: value.variations.map(variation => {
      if (!isRecord(variation) || typeof variation.name !== 'string') {
        throw new Error('Swiggy returned an invalid variantsV2 variation')
      }
      const id = optionalId(variation.id, 'variation ID')
      if (id === undefined) throw new Error('Swiggy returned a variation without an ID')
      if (variation.inStock !== undefined && typeof variation.inStock !== 'number') {
        throw new Error('Swiggy returned an invalid variant stock value')
      }
      if (variation.default !== undefined && typeof variation.default !== 'number') {
        throw new Error('Swiggy returned an invalid variant default')
      }
      let dependsOn: PartyFoodVariantGroup['variations'][number]['dependsOn']
      if (variation.dependsOn !== undefined) {
        if (!isRecord(variation.dependsOn)) throw new Error('Swiggy returned an invalid variant dependency')
        const dependsOnGroup = optionalId(variation.dependsOn.groupId, 'dependent variant group ID')
        const dependsOnVariation = optionalId(variation.dependsOn.variationId, 'dependent variation ID')
        if (dependsOnGroup === undefined || dependsOnVariation === undefined) {
          throw new Error('Swiggy returned an incomplete variant dependency')
        }
        dependsOn = { groupId: dependsOnGroup, variationId: dependsOnVariation }
      }
      return {
        id,
        name: variation.name,
        price: optionalPrice(variation.price, 'variation price'),
        inStock: variation.inStock as number | undefined,
        default: variation.default as number | undefined,
        dependsOn,
      }
    }),
  }
}

function parseAddonGroup(value: unknown): PartyFoodAddonGroup {
  if (!isRecord(value) || typeof value.groupName !== 'string' || !Array.isArray(value.choices)) {
    throw new Error('Swiggy returned an invalid add-on group')
  }
  const groupId = optionalId(value.groupId, 'add-on group ID')
  if (groupId === undefined) throw new Error('Swiggy returned an add-on group without an ID')
  const minAddons = value.minAddons
  const maxAddons = value.maxAddons
  if (minAddons !== undefined && (typeof minAddons !== 'number' || minAddons < 0)) {
    throw new Error('Swiggy returned an invalid minimum add-on count')
  }
  if (maxAddons !== undefined && typeof maxAddons !== 'number') {
    throw new Error('Swiggy returned an invalid maximum add-on count')
  }
  return {
    groupId,
    groupName: value.groupName,
    minAddons: minAddons as number | undefined,
    maxAddons: maxAddons as number | undefined,
    choices: value.choices.map(choice => {
      if (!isRecord(choice) || typeof choice.name !== 'string') {
        throw new Error('Swiggy returned an invalid add-on choice')
      }
      const id = optionalId(choice.id, 'add-on choice ID')
      if (id === undefined) throw new Error('Swiggy returned an add-on choice without an ID')
      const price = optionalPrice(choice.price, 'add-on price')
      if (price === undefined) throw new Error('Swiggy returned an add-on choice without a price')
      return { id, name: choice.name, price }
    }),
  }
}

function parsePartyFoodMenuItem(value: unknown): PartyFoodMenuItem {
  if (!isRecord(value) || typeof value.name !== 'string') {
    throw new Error('Swiggy returned an invalid menu search item')
  }
  if (value.isVeg !== undefined && typeof value.isVeg !== 'boolean') {
    throw new Error('Swiggy returned an invalid menu dietary flag')
  }
  if (value.inStock !== undefined && typeof value.inStock !== 'number') {
    throw new Error('Swiggy returned an invalid menu stock value')
  }
  if (value.hasVariants !== undefined && typeof value.hasVariants !== 'boolean') {
    throw new Error('Swiggy returned an invalid menu variant flag')
  }
  if (value.hasAddons !== undefined && typeof value.hasAddons !== 'boolean') {
    throw new Error('Swiggy returned an invalid menu add-on flag')
  }
  if (value.variations !== undefined && value.variantsV2 !== undefined) {
    throw new Error('Swiggy returned both legacy and variantsV2 customizations for one item')
  }
  if (value.variations !== undefined && !Array.isArray(value.variations)) {
    throw new Error('Swiggy returned invalid legacy menu variations')
  }
  if (value.variantsV2 !== undefined && !Array.isArray(value.variantsV2)) {
    throw new Error('Swiggy returned invalid variantsV2 menu options')
  }
  if (value.addons !== undefined && !Array.isArray(value.addons)) {
    throw new Error('Swiggy returned invalid menu add-ons')
  }
  const menuItemId = optionalText(value.menu_item_id, 'menu item ID')
  const restaurantId = optionalText(value.restaurant_id, 'restaurant ID')
  const priceModel = value.priceModel
  if (priceModel !== undefined && priceModel !== 'additive' && priceModel !== 'combination') {
    throw new Error('Swiggy returned an invalid variant price model')
  }
  return {
    menuItemId,
    restaurantId,
    restaurantName: optionalText(value.restaurant_name, 'restaurant name'),
    name: value.name,
    price: optionalPrice(value.price, 'menu item price'),
    inStock: value.inStock as number | undefined,
    isVeg: value.isVeg,
    imageUrl: optionalText(value.imageUrl, 'menu item image URL'),
    hasVariants: typeof value.hasVariants === 'boolean' ? value.hasVariants : undefined,
    hasAddons: typeof value.hasAddons === 'boolean' ? value.hasAddons : undefined,
    priceModel: priceModel as PartyFoodMenuItem['priceModel'],
    variations: Array.isArray(value.variations)
      ? value.variations.map(parseLegacyVariation)
      : undefined,
    variantsV2: Array.isArray(value.variantsV2)
      ? value.variantsV2.map(parseVariantsV2Group)
      : undefined,
    addons: Array.isArray(value.addons)
      ? value.addons.map(parseAddonGroup)
      : undefined,
  }
}

export function parsePartyFoodMenuSearch(value: unknown): PartyFoodMenuSearchResult {
  const payload = unwrap(value, 'items')
  if (!Array.isArray(payload.items)) throw new Error('Swiggy returned an invalid menu search response')
  const totalItems = payload.totalItems
  const nextOffset = payload.nextOffset
  if (totalItems !== undefined && (
    typeof totalItems !== 'number' || !Number.isInteger(totalItems) || totalItems < 0
  )) {
    throw new Error('Swiggy returned an invalid menu search count')
  }
  if (nextOffset !== undefined && (
    typeof nextOffset !== 'number' || !Number.isInteger(nextOffset) || nextOffset < 0
  )) {
    throw new Error('Swiggy returned an invalid menu search offset')
  }
  if (payload.hasMore !== undefined && typeof payload.hasMore !== 'boolean') {
    throw new Error('Swiggy returned an invalid menu search pagination flag')
  }
  return {
    items: payload.items.map(parsePartyFoodMenuItem),
    query: optionalText(payload.query, 'menu search query'),
    totalItems: totalItems as number | undefined,
    hasMore: payload.hasMore as boolean | undefined,
    nextOffset: nextOffset as number | undefined,
  }
}

export function parsePartyFoodMenuPage(value: unknown): PartyFoodMenuPage {
  const payload = unwrap(value, 'categories')
  const menu = parseFoodMenu(payload)
  const page = payload.page === undefined ? 1 : payload.page
  if (typeof page !== 'number' || !Number.isInteger(page) || page < 1) {
    throw new Error('Swiggy returned an invalid menu page')
  }
  if (payload.hasMore !== undefined && typeof payload.hasMore !== 'boolean') {
    throw new Error('Swiggy returned an invalid menu pagination flag')
  }
  return { menu, page: page as number, hasMore: payload.hasMore === true }
}

function parseCartSelection(value: unknown, idField: 'variation_id'): PartyFoodSelection
function parseCartSelection(value: unknown, idField: 'choice_id'): PartyFoodAddonSelection
function parseCartSelection(
  value: unknown,
  idField: 'variation_id' | 'choice_id',
): PartyFoodSelection | PartyFoodAddonSelection {
  if (!isRecord(value)) throw new Error('Swiggy returned an invalid cart customization')
  const groupId = optionalId(value.group_id ?? value.groupId, 'cart customization group ID')
  const itemId = optionalId(
    value[idField] ?? (idField === 'variation_id' ? value.variationId ?? value.id : value.choiceId ?? value.id),
    'cart customization ID',
  )
  if (groupId === undefined || itemId === undefined) {
    throw new Error('Swiggy returned a cart customization without its IDs')
  }
  const selection = {
    group_id: groupId,
    name: optionalText(value.name, 'cart customization name'),
    price: optionalPrice(value.price, 'cart customization price'),
  }
  return idField === 'variation_id'
    ? { ...selection, variation_id: itemId }
    : { ...selection, choice_id: itemId }
}

function parseCartAddonGroup(value: unknown): PartyFoodAddonGroup {
  if (!isRecord(value)) throw new Error('Swiggy returned an invalid cart add-on group')
  const groupId = optionalId(value.group_id ?? value.groupId, 'cart add-on group ID')
  const name = optionalText(value.name ?? value.groupName, 'cart add-on group name')
  const choices = value.choices ?? value.addons
  if (groupId === undefined || name === undefined || !Array.isArray(choices)) {
    throw new Error('Swiggy returned an incomplete cart add-on group')
  }
  const minAddons = value.minAddons
  const maxAddons = value.maxAddons
  if (minAddons !== undefined && typeof minAddons !== 'number') {
    throw new Error('Swiggy returned an invalid minimum add-on count')
  }
  if (maxAddons !== undefined && typeof maxAddons !== 'number') {
    throw new Error('Swiggy returned an invalid maximum add-on count')
  }
  return {
    groupId,
    groupName: name,
    minAddons: minAddons as number | undefined,
    maxAddons: maxAddons as number | undefined,
    choices: choices.map(choice => {
      if (!isRecord(choice)) throw new Error('Swiggy returned an invalid valid add-on choice')
      const id = optionalId(choice.choice_id ?? choice.choiceId ?? choice.id, 'add-on choice ID')
      const choiceName = optionalText(choice.name, 'add-on choice name')
      const price = optionalPrice(choice.price, 'add-on choice price')
      if (id === undefined || choiceName === undefined || price === undefined) {
        throw new Error('Swiggy returned an incomplete valid add-on choice')
      }
      return { id, name: choiceName, price }
    }),
  }
}

function parsePartyFoodCartItem(value: unknown): PartyFoodCartItem {
  if (
    !isRecord(value) ||
    typeof value.menu_item_id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.quantity !== 'number' ||
    !Number.isFinite(value.quantity) ||
    value.quantity < 0
  ) {
    throw new Error('Swiggy returned an invalid Food cart item')
  }
  if (value.variants !== undefined && value.variantsV2 !== undefined) {
    throw new Error('Swiggy returned both cart variant formats for one item')
  }
  const variants = value.variants === undefined
    ? undefined
    : Array.isArray(value.variants)
      ? value.variants.map(item => parseCartSelection(item, 'variation_id'))
      : (() => { throw new Error('Swiggy returned invalid cart variants') })()
  const variantsV2 = value.variantsV2 === undefined
    ? undefined
    : Array.isArray(value.variantsV2)
      ? value.variantsV2.map(item => parseCartSelection(item, 'variation_id'))
      : (() => { throw new Error('Swiggy returned invalid cart variantsV2') })()
  const addons = value.addons === undefined
    ? undefined
    : Array.isArray(value.addons)
      ? value.addons.map(item => parseCartSelection(item, 'choice_id'))
      : (() => { throw new Error('Swiggy returned invalid cart add-ons') })()
  const validAddons = value.valid_addons === undefined
    ? []
    : Array.isArray(value.valid_addons)
      ? value.valid_addons.map(parseCartAddonGroup)
      : (() => { throw new Error('Swiggy returned invalid valid add-ons') })()
  if (value.in_stock !== undefined && typeof value.in_stock !== 'boolean') {
    throw new Error('Swiggy returned an invalid cart stock status')
  }
  return {
    menu_item_id: value.menu_item_id,
    name: value.name,
    quantity: value.quantity,
    subtotal: optionalPrice(value.subtotal, 'cart item subtotal'),
    total: optionalPrice(value.total, 'cart item total'),
    finalPrice: optionalPrice(value.final_price, 'cart item final price'),
    inStock: value.in_stock,
    variants,
    variantsV2,
    variantFormat: variantsV2?.length
      ? 'variantsV2'
      : variants?.length
        ? 'unknown'
        : undefined,
    addons,
    validAddons,
  }
}

export function parsePartyFoodCart(value: unknown): PartyFoodCart {
  const payload = unwrap(value, 'items')
  if (!Array.isArray(payload.items)) {
    if (typeof payload.addressId === 'string' || typeof payload.cart_id === 'string') {
      return { items: [] }
    }
    throw new Error('Swiggy returned an invalid Food cart response')
  }
  const restaurantValue = payload.restaurant
  let restaurant: PartyFoodCart['restaurant']
  if (restaurantValue === null) {
    restaurant = null
  } else if (restaurantValue !== undefined) {
    if (!isRecord(restaurantValue)) throw new Error('Swiggy returned invalid Food cart restaurant data')
    restaurant = {
      id: optionalText(restaurantValue.id, 'cart restaurant ID'),
      name: optionalText(restaurantValue.name, 'cart restaurant name'),
    }
  }
  const pricingValue = payload.pricing
  let pricing: PartyFoodCart['pricing']
  if (pricingValue !== undefined) {
    if (!isRecord(pricingValue)) throw new Error('Swiggy returned invalid Food cart pricing')
    pricing = {
      itemTotal: optionalPrice(pricingValue.item_total, 'cart item total'),
      deliveryCharge: optionalPrice(pricingValue.delivery_charge, 'cart delivery charge'),
      deliveryChargeStrikeoff: optionalPrice(pricingValue.delivery_charge_strikeoff, 'cart delivery charge strikeoff'),
      taxesAndCharges: optionalPrice(pricingValue.taxes_and_charges, 'cart taxes and charges'),
      toPay: optionalPrice(pricingValue.to_pay, 'cart total'),
    }
  }
  const offersValue = payload.offers
  let offers: PartyFoodCart['offers']
  if (offersValue !== undefined) {
    if (!isRecord(offersValue)) throw new Error('Swiggy returned invalid Food cart offers')
    const couponApplied = offersValue.coupon_applied
    if (couponApplied !== undefined && couponApplied !== null && typeof couponApplied !== 'string') {
      throw new Error('Swiggy returned an invalid applied coupon')
    }
    offers = {
      couponApplied: couponApplied as string | null | undefined,
      couponDiscount: optionalPrice(offersValue.coupon_discount, 'coupon discount'),
      freeDeliveryApplied: typeof offersValue.free_delivery_applied === 'boolean'
        ? offersValue.free_delivery_applied
        : undefined,
    }
  }
  return {
    cartId: optionalText(payload.cart_id, 'cart ID'),
    restaurant,
    items: payload.items.map(parsePartyFoodCartItem),
    pricing,
    offers,
  }
}

export function parsePartyFoodCoupons(value: unknown): PartyFoodCouponSection[] {
  const payload = unwrap(value, 'coupon_sections')
  if (!Array.isArray(payload.coupon_sections)) {
    throw new Error('Swiggy returned an invalid Food coupon response')
  }
  return payload.coupon_sections.map(section => {
    if (!isRecord(section) || !Array.isArray(section.coupons)) {
      throw new Error('Swiggy returned an invalid Food coupon section')
    }
    return {
      title: optionalText(section.title, 'coupon section title'),
      coupons: section.coupons.map(coupon => {
        if (!isRecord(coupon)) throw new Error('Swiggy returned an invalid Food coupon')
        if (coupon.applicable !== undefined && typeof coupon.applicable !== 'boolean') {
          throw new Error('Swiggy returned an invalid coupon applicability value')
        }
        return {
          id: optionalText(coupon.id, 'coupon code'),
          applicable: coupon.applicable as boolean | undefined,
          title: optionalText(coupon.title, 'coupon title'),
          subtitle: optionalText(coupon.subtitle, 'coupon subtitle'),
          description: optionalText(coupon.description, 'coupon description'),
        }
      }),
    }
  })
}

export function buildPartyMenuSearchArguments(
  query: string,
  addressId: string,
  restaurantId: string,
  vegetarian: boolean,
) {
  const normalizedQuery = query.trim()
  if (!normalizedQuery || normalizedQuery.length > 256) {
    throw new Error('Enter a menu search query up to 256 characters')
  }
  if (!addressId.trim()) throw new Error('Select a saved delivery address before searching menu items')
  if (!restaurantId.trim()) throw new Error('Select a live restaurant before searching its menu')
  return {
    query: normalizedQuery,
    addressId,
    restaurantIdOfAddedItem: restaurantId,
    ...(vegetarian ? { vegFilter: 1 } : {}),
  }
}

export function buildPartyFoodCartItem(
  item: PartyFoodMenuItem,
  quantity: number,
  selectedVariations: Array<{ groupId: FoodOptionId; variationId: FoodOptionId }>,
): PartyFoodCartItemInput {
  if (!item.menuItemId) throw new Error('Swiggy did not return a menu item ID for this dish')
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    throw new Error('Choose a quantity from 1 to 99')
  }
  if (item.inStock === 0) throw new Error('This live menu item is out of stock')
  if (item.variations && item.variantsV2) {
    throw new Error('This menu item returned conflicting customization formats')
  }

  const selected = selectedVariations.map(selection => ({
    groupId: selection.groupId,
    variationId: selection.variationId,
  }))
  if (item.variantsV2) {
    const groups = item.variantsV2
    const selectedByGroup = new Map(selected.map(choice => [String(choice.groupId), choice.variationId]))
    if (selected.length !== groups.length || groups.some(group =>
      !selected.some(choice => choice.groupId === group.groupId &&
        group.variations.some(variation => variation.id === choice.variationId &&
          variation.inStock !== 0 &&
          (!variation.dependsOn ||
            selectedByGroup.get(String(variation.dependsOn.groupId)) === variation.dependsOn.variationId))
      )
    )) {
      throw new Error('Choose an available variant for each required menu group')
    }
    return {
      menu_item_id: item.menuItemId,
      quantity,
      variantsV2: selected.map(choice => ({ group_id: choice.groupId, variation_id: choice.variationId })),
    }
  }

  if (item.variations?.length) {
    const groups = [...new Set(item.variations.map(variation => variation.groupId).filter(
      (groupId): groupId is FoodOptionId => groupId !== undefined
    ))]
    if (groups.length === 0 || selected.length !== groups.length || groups.some(groupId =>
      !selected.some(choice => choice.groupId === groupId && item.variations?.some(variation =>
        variation.groupId === groupId && variation.id === choice.variationId && variation.inStock !== 0
      ))
    )) {
      throw new Error('Choose an available variant for each required menu group')
    }
    return {
      menu_item_id: item.menuItemId,
      quantity,
      variants: selected.map(choice => ({ group_id: choice.groupId, variation_id: choice.variationId })),
    }
  }

  if (selected.length > 0) throw new Error('This menu item has no selectable variants')
  return { menu_item_id: item.menuItemId, quantity }
}

export function buildPartyAddonSelections(
  groups: PartyFoodAddonGroup[],
  selectedChoiceIds: Record<string, FoodOptionId[]>,
): PartyFoodAddonSelection[] {
  return groups.flatMap(group => {
    const selected = selectedChoiceIds[String(group.groupId)] || []
    const maximum = group.maxAddons === undefined || group.maxAddons <= 0 ? Infinity : group.maxAddons
    if (selected.length < (group.minAddons || 0) || selected.length > maximum) {
      throw new Error(`Choose between ${group.minAddons || 0} and ${maximum === Infinity ? 'any number of' : maximum} add-ons for ${group.groupName}`)
    }
    return selected.map(id => {
      const choice = group.choices.find(option => option.id === id)
      if (!choice) throw new Error('Choose add-ons from the live valid-addons list')
      return {
        choice_id: choice.id,
        group_id: group.groupId,
        name: choice.name,
        price: choice.price,
      }
    })
  })
}

export function foodCartItemToUpdateInput(item: PartyFoodCartItem): PartyFoodCartItemInput {
  const input: PartyFoodCartItemInput = {
    menu_item_id: item.menu_item_id,
    quantity: item.quantity,
  }
  if (item.variants?.length) {
    const selections = item.variants.map(selection => {
      if (
        selection.group_id === undefined ||
        selection.variation_id === undefined ||
        selection.group_id === '' ||
        selection.variation_id === ''
      ) {
        throw new Error('Cannot safely preserve an existing customized cart item')
      }
      return {
        group_id: selection.group_id,
        variation_id: selection.variation_id,
        ...(selection.name ? { name: selection.name } : {}),
        ...(selection.price === undefined ? {} : { price: selection.price }),
      }
    })
    if (item.variantFormat === 'variantsV2') input.variantsV2 = selections
    else if (item.variantFormat === 'legacy') input.variants = selections
    else throw new Error('Cannot safely preserve an existing customized cart item because its variant format is unknown')
  } else if (item.variantsV2?.length) {
    input.variantsV2 = item.variantsV2
  }
  if (item.addons?.length) {
    input.addons = item.addons.map(selection => {
      if (
        selection.group_id === undefined ||
        selection.choice_id === undefined ||
        selection.group_id === '' ||
        selection.choice_id === ''
      ) {
        throw new Error('Cannot safely preserve an existing cart add-on')
      }
      return {
        group_id: selection.group_id,
        choice_id: selection.choice_id,
        ...(selection.name ? { name: selection.name } : {}),
        ...(selection.price === undefined ? {} : { price: selection.price }),
      }
    })
  }
  return input
}

export function requiresPartyRestaurantSwitch(cart: PartyFoodCart, targetRestaurantId: string): boolean {
  return cart.items.length > 0 && cart.restaurant?.id !== targetRestaurantId
}

export function partyCartVariantSignature(item: {
  menu_item_id: string
  variants?: PartyFoodSelection[]
  variantsV2?: PartyFoodSelection[]
}) {
  const variants = item.variantsV2 || item.variants || []
  return JSON.stringify([
    item.menu_item_id,
    variants
      .map(variant => [String(variant.group_id), String(variant.variation_id)])
      .sort(([groupA, variationA], [groupB, variationB]) =>
        groupA.localeCompare(groupB) || variationA.localeCompare(variationB)
      ),
  ])
}

export function applyPartyCartVariantFormats(
  cart: PartyFoodCart,
  knownFormats: Record<string, 'legacy' | 'variantsV2'>,
): PartyFoodCart {
  return {
    ...cart,
    items: cart.items.map(item => {
      if (item.variantFormat === 'variantsV2') return item
      const format = knownFormats[partyCartVariantSignature(item)]
      return format ? { ...item, variantFormat: format } : item
    }),
  }
}

export function buildPartyFoodCartItems(
  cart: PartyFoodCart,
  targetRestaurantId: string,
  newItem: PartyFoodCartItemInput,
  switchConfirmed = false,
): PartyFoodCartItemInput[] {
  if (requiresPartyRestaurantSwitch(cart, targetRestaurantId)) {
    if (!switchConfirmed) throw new Error('Confirm replacing the existing single-restaurant Food cart')
    return [newItem]
  }
  return [...cart.items.map(foodCartItemToUpdateInput), newItem]
}

export function buildPartyCartAddonUpdate(
  cart: PartyFoodCart,
  itemIndex: number,
  selectedAddons: PartyFoodAddonSelection[],
): PartyFoodCartItemInput[] {
  if (!cart.items[itemIndex]) throw new Error('The selected cart item is no longer available')
  return cart.items.map((item, index) => {
    const input = foodCartItemToUpdateInput(item)
    return index === itemIndex ? { ...input, addons: selectedAddons } : input
  })
}

export function comparePartyBudget(budget: number, cartTotal?: number) {
  if (budget <= 0 || cartTotal === undefined) {
    return { budget, cartTotal, remaining: undefined, overBudget: false }
  }
  return {
    budget,
    cartTotal,
    remaining: budget - cartTotal,
    overBudget: cartTotal > budget,
  }
}
