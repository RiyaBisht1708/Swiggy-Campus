import { describe, expect, it } from 'vitest'
import { buildFoodRestaurantSearchArguments } from './mcp'
import {
  applyPartyCartVariantFormats,
  buildPartyAddonSelections,
  buildPartyCartAddonUpdate,
  buildPartyFoodCartItem,
  buildPartyFoodCartItems,
  buildPartyMenuSearchArguments,
  comparePartyBudget,
  foodCartItemToUpdateInput,
  parsePartyFoodCart,
  parsePartyFoodCoupons,
  parsePartyFoodMenuPage,
  parsePartyFoodMenuSearch,
  partyCartVariantSignature,
  requiresPartyRestaurantSwitch,
  type PartyFoodCart,
  type PartyFoodMenuItem,
} from './partyFood'

const addressId = 'address-fixture-1'
const restaurantId = 'restaurant-fixture-1'

const liveCart = (): PartyFoodCart => {
  const cart = parsePartyFoodCart({
    cart_id: 'cart-fixture-1',
    restaurant: { id: restaurantId, name: 'Test Kitchen' },
    items: [{
      menu_item_id: 'item-fixture-1',
      name: 'Paneer Pizza',
      quantity: 1,
      subtotal: 240,
      total: 240,
      final_price: 240,
      variants: [{ group_id: 'size-group', variation_id: 'large', name: 'Large' }],
      addons: [{ group_id: 'extra-group', id: 'cheese', name: 'Extra cheese', price: 30 }],
      valid_addons: [{
        group_id: 'extra-group',
        name: 'Extras',
        minAddons: 0,
        maxAddons: 1,
        choices: [{ id: 'cheese', name: 'Extra cheese', price: 30 }],
      }],
    }],
    pricing: {
      item_total: 270,
      delivery_charge: 20,
      delivery_charge_strikeoff: 40,
      taxes_and_charges: 12,
      to_pay: 302,
    },
    offers: { coupon_applied: null, coupon_discount: 0 },
  })
  return applyPartyCartVariantFormats(cart, {
    [partyCartVariantSignature(cart.items[0])]: 'legacy',
  })
}

describe('Party Food MCP mapping', () => {
  it('uses the chosen saved address and existing party preferences for live discovery', () => {
    expect(buildFoodRestaurantSearchArguments('  Italian  ', addressId))
      .toEqual({ query: 'Italian', addressId })
    expect(buildPartyMenuSearchArguments('Margherita Pizza', addressId, restaurantId, true))
      .toEqual({
        query: 'Margherita Pizza',
        addressId,
        restaurantIdOfAddedItem: restaurantId,
        vegFilter: 1,
      })
    expect(() => buildPartyMenuSearchArguments('pizza', '', restaurantId, false))
      .toThrow('Select a saved delivery address')
  })

  it('parses live menu items and preserves returned variant formats and IDs', () => {
    const result = parsePartyFoodMenuSearch({
      items: [{
        menu_item_id: 'menu-item-42',
        restaurant_id: restaurantId,
        restaurant_name: 'Test Kitchen',
        name: 'Margherita Pizza',
        price: 240,
        hasVariants: true,
        variantsV2: [{
          groupId: 'size-group',
          name: 'Size',
          variations: [{ id: 'large-id', name: 'Large', price: 80, inStock: 1 }],
        }],
        addons: [{
          groupId: 'extra-group',
          groupName: 'Extras',
          minAddons: 0,
          maxAddons: -1,
          choices: [{ id: 'cheese-id', name: 'Extra cheese', price: 30 }],
        }],
      }],
      totalItems: 1,
      hasMore: false,
    })

    expect(result.items[0]).toMatchObject({
      menuItemId: 'menu-item-42',
      restaurantId,
      variantsV2: [{ groupId: 'size-group', variations: [{ id: 'large-id', name: 'Large' }] }],
      addons: [{ groupId: 'extra-group', choices: [{ id: 'cheese-id', name: 'Extra cheese' }] }],
    })
  })

  it('maps nested menu pages while preserving pagination', () => {
    const page = parsePartyFoodMenuPage({
      data: {
        restaurant: { id: restaurantId, name: 'Test Kitchen' },
        categories: [{ title: 'Pizzas', items: [{ id: 'menu-item-42', name: 'Margherita Pizza', price: 240 }] }],
        page: 2,
        hasMore: true,
      },
    })
    expect(page.page).toBe(2)
    expect(page.hasMore).toBe(true)
    expect(page.menu.categories[0].items?.[0].id).toBe('menu-item-42')
  })

  it('builds the correct variantsV2 and legacy cart item shapes from returned IDs', () => {
    const variantsV2Item: PartyFoodMenuItem = {
      menuItemId: 'menu-item-42',
      name: 'Margherita Pizza',
      variantsV2: [{
        groupId: 'size-group',
        name: 'Size',
        variations: [{ id: 'large-id', name: 'Large', inStock: 1 }],
      }],
    }
    expect(buildPartyFoodCartItem(variantsV2Item, 3, [
      { groupId: 'size-group', variationId: 'large-id' },
    ])).toEqual({
      menu_item_id: 'menu-item-42',
      quantity: 3,
      variantsV2: [{ group_id: 'size-group', variation_id: 'large-id' }],
    })
    expect(() => buildPartyFoodCartItem(variantsV2Item, 1, []))
      .toThrow('Choose an available variant')

    const legacyItem: PartyFoodMenuItem = {
      menuItemId: 'menu-item-legacy',
      name: 'Paneer Wrap',
      variations: [{ id: 12, groupId: 7, name: 'Regular' }],
    }
    expect(buildPartyFoodCartItem(legacyItem, 1, [{ groupId: 7, variationId: 12 }]))
      .toEqual({
        menu_item_id: 'menu-item-legacy',
        quantity: 1,
        variants: [{ group_id: 7, variation_id: 12 }],
      })
  })

  it('uses cart-returned valid add-ons and enforces their selection limits', () => {
    const cart = liveCart()
    const group = cart.items[0].validAddons[0]
    expect(buildPartyAddonSelections([group], { 'extra-group': ['cheese'] })).toEqual([{
      choice_id: 'cheese',
      group_id: 'extra-group',
      name: 'Extra cheese',
      price: 30,
    }])
    expect(() => buildPartyAddonSelections([group], { 'extra-group': ['not-returned'] }))
      .toThrow('Choose add-ons from the live valid-addons list')
    expect(() => buildPartyAddonSelections([{ ...group, minAddons: 1 }], {}))
      .toThrow('Choose between 1')
  })

  it('preserves cart customization IDs while building cart mutations', () => {
    const cart = liveCart()
    expect(foodCartItemToUpdateInput(cart.items[0])).toEqual({
      menu_item_id: 'item-fixture-1',
      quantity: 1,
      variants: [{ group_id: 'size-group', variation_id: 'large', name: 'Large' }],
      addons: [{ group_id: 'extra-group', choice_id: 'cheese', name: 'Extra cheese', price: 30 }],
    })
    const newItem = { menu_item_id: 'item-fixture-2', quantity: 2 }
    expect(buildPartyFoodCartItems(cart, restaurantId, newItem)).toHaveLength(2)
    expect(buildPartyCartAddonUpdate(cart, 0, [{
      choice_id: 'cheese',
      group_id: 'extra-group',
      name: 'Extra cheese',
      price: 30,
    }])).toMatchObject([{ menu_item_id: 'item-fixture-1', addons: [{ choice_id: 'cheese' }] }])
  })

  it('does not guess an existing cart variant format and preserves a known variantsV2 format', () => {
    const unknownFormatCart = parsePartyFoodCart({
      restaurant: { id: restaurantId, name: 'Test Kitchen' },
      items: [{
        menu_item_id: 'item-fixture-1',
        name: 'Paneer Pizza',
        quantity: 1,
        variants: [{ group_id: 'size-group', variation_id: 'large' }],
      }],
    })
    expect(() => foodCartItemToUpdateInput(unknownFormatCart.items[0]))
      .toThrow('variant format is unknown')

    const knownFormatCart = applyPartyCartVariantFormats(unknownFormatCart, {
      [partyCartVariantSignature(unknownFormatCart.items[0])]: 'variantsV2',
    })
    expect(foodCartItemToUpdateInput(knownFormatCart.items[0])).toEqual({
      menu_item_id: 'item-fixture-1',
      quantity: 1,
      variantsV2: [{ group_id: 'size-group', variation_id: 'large' }],
    })
  })

  it('requires explicit confirmation before replacing a one-restaurant cart', () => {
    const cart = liveCart()
    const differentRestaurant = 'restaurant-fixture-2'
    expect(requiresPartyRestaurantSwitch(cart, differentRestaurant)).toBe(true)
    expect(() => buildPartyFoodCartItems(cart, differentRestaurant, {
      menu_item_id: 'new-item',
      quantity: 1,
    })).toThrow('Confirm replacing the existing single-restaurant Food cart')
    expect(buildPartyFoodCartItems(cart, differentRestaurant, {
      menu_item_id: 'new-item',
      quantity: 1,
    }, true)).toEqual([{ menu_item_id: 'new-item', quantity: 1 }])
  })

  it('maps live cart charges and computes the party budget difference without estimating fees', () => {
    const cart = liveCart()
    expect(cart.pricing).toEqual({
      itemTotal: 270,
      deliveryCharge: 20,
      deliveryChargeStrikeoff: 40,
      taxesAndCharges: 12,
      toPay: 302,
    })
    expect(comparePartyBudget(500, cart.pricing?.toPay)).toEqual({
      budget: 500,
      cartTotal: 302,
      remaining: 198,
      overBudget: false,
    })
    expect(comparePartyBudget(250, cart.pricing?.toPay).overBudget).toBe(true)
    expect(comparePartyBudget(0, cart.pricing?.toPay).remaining).toBeUndefined()
  })

  it('accepts the documented empty-cart response without fabricating cart contents', () => {
    expect(parsePartyFoodCart({ addressId })).toEqual({ items: [] })
  })

  it('parses only returned coupon codes and applicability', () => {
    expect(parsePartyFoodCoupons({
      coupon_sections: [{
        title: 'COD offers',
        coupons: [{ id: 'SAVE10', applicable: true, title: 'Save ₹10' }],
      }],
    })).toEqual([{
      title: 'COD offers',
      coupons: [{
        id: 'SAVE10',
        applicable: true,
        title: 'Save ₹10',
        subtitle: undefined,
        description: undefined,
      }],
    }])
  })
})
