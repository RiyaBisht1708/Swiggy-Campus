export type Cat = 'Starter' | 'Main' | 'Dessert' | 'Drink' | 'Breakfast' | 'Snack'
export interface Item { name: string; price: number; cat: Cat; serves: number; veg: boolean }
export interface Restaurant { id: string; name: string; icon: string; cuisine: string; rating: number; km: number; area: string; seats: number; packed: boolean; decor: boolean; events: boolean; cutoff: number; image: string; menu: Item[] }

// "Name:price:category:serves:veg(1/0)"
const parse = (s: string): Item[] => s.split(';').map(x => {
  const [name, price, cat, serves, veg] = x.split(':')
  return { name, price: +price, cat: cat as Cat, serves: +serves, veg: veg === '1' }
})
const house = (p: number) => `Brownie:${90 + p}:Dessert:1:1;Celebration Cake (500 g):${420 + p * 4}:Dessert:6:1;Mocktail:${80 + p}:Drink:1:1;Cold Coffee:${70 + p}:Drink:1:1;Sandwich:${80 + p}:Snack:1:1;Poha:${50 + p}:Breakfast:1:1`
const make = (id: string, name: string, icon: string, cuisine: string, rating: number, km: number, area: string, seats: number, packed: boolean, decor: boolean, events: boolean, cutoff: number, tier: number, menu: string): Restaurant =>
  ({ id, name, icon, cuisine, rating, km, area, seats, packed, decor, events, cutoff, image: `/images/photos/${id === 'tadka' ? 'north-indian' : id === 'slice' ? 'pizza' : id === 'wok' ? 'chinese' : id === 'biryani' ? 'biryani' : id === 'dosa' ? 'dosa' : id === 'cafe' ? 'cafe' : id === 'burger' ? 'burger' : 'terrace'}.jpg`, menu: parse(`${menu};${house(tier)}`) })

export const restaurants: Restaurant[] = [
  make('tadka', 'Tadka House', '🍛', 'North Indian', 4.4, 1.8, 'College Road', 60, true, true, true, 2, 10, 'Paneer Tikka:250:Starter:3:1;Chicken Tikka:290:Starter:3:0;Veg Thali:160:Main:1:1;Rajma Rice:130:Main:1:1;Roti and Paneer:180:Main:1:1'),
  make('slice', 'Slice Society', '🍕', 'Italian', 4.3, 3.2, 'Sanjay Place', 35, true, true, true, 1, 20, 'Garlic Bread:140:Starter:2:1;Farmhouse Pizza:350:Main:3:1;Penne Pasta:280:Main:2:1;Chicken Pizza:420:Main:3:0'),
  make('wok', 'Wok This Way', '🥡', 'Chinese', 4.2, 4.5, 'Kamla Nagar', 40, true, false, true, 2, 10, 'Spring Rolls:180:Starter:3:1;Momos:110:Snack:1:1;Hakka Noodles:190:Main:2:1;Chilli Chicken:260:Starter:3:0;Veg Fried Rice:180:Main:2:1'),
  make('biryani', 'Dum Stories', '🍲', 'Mughlai', 4.6, 6.1, 'Civil Lines', 80, true, false, true, 3, 15, 'Hara Bhara Kebab:220:Starter:3:1;Veg Biryani:220:Main:1:1;Chicken Biryani:270:Main:1:0;Chicken Kebab:300:Starter:3:0'),
  make('dosa', 'Filter & Ghee', '🥞', 'South Indian', 4.5, 2.4, 'Dayalbagh', 30, false, false, false, 1, 0, 'Medu Vada:90:Starter:2:1;Masala Dosa:110:Main:1:1;Idli Sambar:80:Breakfast:1:1;Curd Rice:100:Main:1:1'),
  make('cafe', 'The Quiet Bean', '☕', 'Cafe', 4.7, 8.3, 'Taj Ganj', 25, false, true, true, 2, 40, 'Loaded Fries:190:Starter:2:1;Club Sandwich:220:Main:1:1;White Sauce Pasta:290:Main:2:1'),
  make('burger', 'Bun Intended', '🍔', 'Fast Food', 4.1, 9.4, 'Sikandra', 50, true, true, true, 1, 5, 'French Fries:120:Starter:2:1;Veg Burger:110:Main:1:1;Chicken Burger:150:Main:1:0'),
  make('lawn', 'Marigold Terrace', '🌼', 'North Indian', 4.5, 13, 'Fatehabad Road', 150, true, true, true, 4, 60, 'Paneer Platter:450:Starter:5:1;Dal Makhani and Naan:240:Main:1:1;Chicken Curry and Rice:300:Main:1:0'),
]
export const decorations = [
  { name: 'Birthday decoration', price: 800, icon: '🎂' }, { name: 'Balloon setup', price: 500, icon: '🎈' },
  { name: 'Table decoration', price: 350, icon: '🕯️' }, { name: 'Theme decoration', price: 1500, icon: '🎭' },
  { name: 'Anniversary surprise', price: 900, icon: '💐' }, { name: 'Message card', price: 100, icon: '💌' },
]
export const packItems = [['Burger', 90], ['Pastry', 60], ['Cold drink', 40], ['Two donuts', 80], ['Chips', 20]] as const
export const windows: Record<string, number> = { Breakfast: 8, Lunch: 13, Snacks: 17, Dinner: 20 }
