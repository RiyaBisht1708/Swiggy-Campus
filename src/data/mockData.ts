export interface AiPreset {
  id: string
  label: string
  prompt: string
  targetPackId: number
}

export interface PartyPackAddOn {
  name: string
  price: number
}

export interface PartyPack {
  id: number
  restaurant: string
  title: string
  occasion: 'Birthday' | 'Exam Over' | 'Movie Night' | 'Get-Together'
  serves: number
  price: number
  originalPrice: number
  rating: number
  distance: string
  type: 'veg' | 'non-veg' | 'mixed'
  badge: string
  tags: string[]
  summary: string
  items: string[]
  addOns: PartyPackAddOn[]
  defaultSlot: string
  image: string
}

export const AI_PRESETS: AiPreset[] = [
  {
    id: 'exam',
    label: 'Exam-Over Bash',
    prompt: 'Exam-over party for 8, ₹2,000, 4 veg / 4 non-veg, need cake + drinks',
    targetPackId: 1,
  },
  {
    id: 'birthday',
    label: 'Midnight Birthday',
    prompt: 'Hostel birthday at 11:30 PM for 6, pure veg, ₹1,500, chocolate cake',
    targetPackId: 2,
  },
  {
    id: 'movie',
    label: 'Movie Night Box',
    prompt: 'Movie night snacks for 4, under ₹1,000, popcorn + burgers + cold drinks',
    targetPackId: 3,
  },
]

export const PARTY_PACKS: PartyPack[] = [
  {
    id: 1,
    restaurant: "La Pino'z + Domino's",
    title: 'Exam-Over Pizza & Cake Pack',
    occasion: 'Exam Over',
    serves: 8,
    price: 1899,
    originalPrice: 2450,
    rating: 4.4,
    distance: '1.2 km',
    type: 'mixed',
    badge: '22% OFF for 8+',
    tags: ['Pre-book slot', 'Decor add-on'],
    summary: '2 Veg Pizzas, 2 Chicken Pizzas, 500g Truffle Cake & 8 Drinks',
    items: [
      '2 Medium Veg Pizzas (4 slices each)',
      '2 Medium Chicken Pizzas',
      '1 Chocolate Truffle Cake (500g)',
      '8x Cold Drinks (250ml)',
    ],
    addOns: [
      { name: 'Extra Garlic Bread (2 pcs)', price: 149 },
      { name: 'Party Poppers & Balloons Kit', price: 199 },
    ],
    defaultSlot: 'Tomorrow, 9:00 PM',
    image: '/images/photos/pizza.jpg',
  },
  {
    id: 2,
    restaurant: 'Oven Story + CakeZone',
    title: 'Midnight Hostel Birthday Combo',
    occasion: 'Birthday',
    serves: 6,
    price: 1399,
    originalPrice: 1799,
    rating: 4.5,
    distance: '0.9 km',
    type: 'veg',
    badge: 'Free 500g Cake',
    tags: ['Pre-book slot', 'Decor add-on'],
    summary: '3 Classic Veg Pizzas, Garlic Bread, Dutch Truffle Cake & 6 Drinks',
    items: [
      '3 Classic Veg Pizzas',
      '1 Dutch Truffle Cake (500g)',
      '1 Cheesy Garlic Bread + Dip',
      '6x Cold Drinks (250ml)',
    ],
    addOns: [
      { name: 'Birthday Candles & Foil Balloon', price: 129 },
      { name: 'Choco Lava Cake (Box of 4)', price: 249 },
    ],
    defaultSlot: 'Tonight, 11:30 PM',
    image: '/images/birthday-cake.jpg',
  },
  {
    id: 3,
    restaurant: 'Burger Singh & Co.',
    title: 'Movie Night Munchies Box',
    occasion: 'Movie Night',
    serves: 4,
    price: 899,
    originalPrice: 1199,
    rating: 4.3,
    distance: '1.1 km',
    type: 'mixed',
    badge: 'Flat ₹300 OFF',
    tags: ['Pre-book slot'],
    summary: '4 Gourmet Burgers, Loaded Fries, Peri-Peri Popcorn & 4 Mojitos',
    items: [
      '2 Crispy Veg Burgers + 2 Chicken Burgers',
      '2 Large Loaded Cheese Fries',
      '1 Jumbo Peri-Peri Popcorn Tub',
      '4x Virgin Mojito / Cold Coffee',
    ],
    addOns: [
      { name: 'Extra Cheese Nachos Dip Box', price: 179 },
      { name: 'Churros with Chocolate Dip', price: 159 },
    ],
    defaultSlot: 'Tonight, 10:00 PM',
    image: '/images/photos/burger.jpg',
  },
  {
    id: 4,
    restaurant: 'Wow! Momo & Chinese Hub',
    title: 'Hostel Movie Marathon Platter',
    occasion: 'Movie Night',
    serves: 6,
    price: 999,
    originalPrice: 1349,
    rating: 4.2,
    distance: '1.5 km',
    type: 'veg',
    badge: '25% OFF Group Box',
    tags: ['Pre-book slot'],
    summary: '24 Veg Momos, Chilli Potato, Spring Rolls & 6 Iced Teas',
    items: [
      '12 Steamed + 12 Kurkure Veg Momos',
      '2 Honey Chilli Potato Boxes',
      '12 Veg Spring Rolls',
      '6x Peach Iced Tea',
    ],
    addOns: [
      { name: 'Extra Spicy Schezwan Dip', price: 49 },
      { name: 'Brownie Bites (6 pcs)', price: 199 },
    ],
    defaultSlot: 'Tonight, 9:30 PM',
    image: '/images/photos/chinese.jpg',
  },
  {
    id: 5,
    restaurant: 'Behrouz Biryani',
    title: 'Grand Get-Together Biryani Handi',
    occasion: 'Get-Together',
    serves: 12,
    price: 2999,
    originalPrice: 3800,
    rating: 4.6,
    distance: '2.0 km',
    type: 'mixed',
    badge: 'Save ₹801',
    tags: ['Pre-book slot'],
    summary: '2 Veg Handis, 2 Chicken Handis, Raita, Salan & 12 Gulab Jamuns',
    items: [
      '2 Subz-e-Biryani Handis (serves 6)',
      '2 Dum Gosht / Chicken Biryani Handis (serves 6)',
      'Mint Raita & Mirchi Ka Salan',
      '12x Warm Gulab Jamuns',
    ],
    addOns: [
      { name: 'Falafel / Chicken Kebab Platter', price: 399 },
      { name: 'Party Cold Drinks Pack (2 x 2L)', price: 190 },
    ],
    defaultSlot: 'Tomorrow, 8:00 PM',
    image: '/images/biryani-handi.jpg',
  },
  {
    id: 6,
    restaurant: 'Theobroma + Belgian Waffle',
    title: 'Sweet Birthday & Get-Together Box',
    occasion: 'Birthday',
    serves: 8,
    price: 1649,
    originalPrice: 2050,
    rating: 4.7,
    distance: '1.4 km',
    type: 'veg',
    badge: '20% OFF + Free Candles',
    tags: ['Pre-book slot', 'Decor add-on'],
    summary: '1kg Red Velvet Cake, 8 Mini Waffles, Brownie Box & Cold Coffee',
    items: [
      '1 Red Velvet Cream Cheese Cake (1kg)',
      '8 Assorted Mini Belgian Waffles',
      '1 Box of 6 Overload Brownies',
      '8x Classic Cold Coffee',
    ],
    addOns: [
      { name: 'Custom Name Cake Topper', price: 99 },
      { name: 'Fairy Lights + Balloon Strip', price: 249 },
    ],
    defaultSlot: 'Tomorrow, 11:30 PM',
    image: '/images/cake-waffles.jpg',
  },
]

export interface CafeMenuItem {
  name: string
  price: number
  veg: boolean
}

export interface CafeVenue {
  id: string
  name: string
  cuisine: string
  cuisineTags: string[]
  costPerPerson: number
  rating: number
  reviews: number
  distanceKm: number
  maxSeats: number
  vibeBadge: string
  categories: string[]
  description: string
  hours: string
  seatingOptions: string[]
  services: string[]
  image: string
  menu: CafeMenuItem[]
}

export const CAFE_VENUES: CafeVenue[] = [
  {
    id: 'quiet-bean',
    name: 'The Quiet Bean',
    cuisine: 'Café & Continental',
    cuisineTags: ['Café', 'Continental'],
    costPerPerson: 350,
    rating: 4.7,
    reviews: 410,
    distanceKm: 1.1,
    maxSeats: 12,
    vibeBadge: 'Aesthetic',
    categories: ['Aesthetic Cafés', 'Study-Friendly', 'Date Night'],
    description: 'Sunlit corner café with pour-over coffee, pasta bowls, and power outlets.',
    hours: '9:00 AM – 11:00 PM',
    seatingOptions: ['Indoor', 'Outdoor'],
    services: ['Cake Arrangement', 'Group Table', 'High-Speed Wi-Fi'],
    image: '/images/photos/cafe.jpg',
    menu: [
      { name: 'Iced Hazelnut Latte', price: 180, veg: true },
      { name: 'Truffle Mushroom Pasta', price: 340, veg: true },
      { name: 'Grilled Herb Chicken Sandwich', price: 290, veg: false },
      { name: 'Avocado & Feta Sourdough Toast', price: 260, veg: true },
      { name: 'Biscoff Cheesecake Slice', price: 240, veg: true },
    ],
  },
  {
    id: 'skydeck-bistro',
    name: 'SkyDeck Bistro',
    cuisine: 'Multi-cuisine',
    cuisineTags: ['Multi-cuisine', 'Continental'],
    costPerPerson: 650,
    rating: 4.5,
    reviews: 320,
    distanceKm: 2.3,
    maxSeats: 24,
    vibeBadge: 'Rooftop',
    categories: ['Rooftop', 'Date Night', 'Birthday Outings'],
    description: 'Open-air rooftop dining with fairy lights, mocktails, and wood-fired platters.',
    hours: '12:00 PM – 12:30 AM',
    seatingOptions: ['Rooftop', 'Indoor', 'Outdoor'],
    services: ['Birthday Decor', 'Cake Arrangement', 'Group Table'],
    image: '/images/skydeck-bistro.jpg',
    menu: [
      { name: 'Peri-Peri Paneer Skewers', price: 320, veg: true },
      { name: 'Smoked BBQ Chicken Wings', price: 360, veg: false },
      { name: 'Wood-Fired Margherita Pizza', price: 420, veg: true },
      { name: 'Mediterranean Mezze Platter', price: 480, veg: true },
      { name: 'Virgin Berry Mojito Pitcher', price: 390, veg: true },
    ],
  },
  {
    id: 'chai-chapter',
    name: 'Chai & Chapter',
    cuisine: 'Café',
    cuisineTags: ['Café'],
    costPerPerson: 180,
    rating: 4.4,
    reviews: 530,
    distanceKm: 0.6,
    maxSeats: 10,
    vibeBadge: 'Budget Pick',
    categories: ['Budget-Friendly', 'Study-Friendly'],
    description: 'Pocket-friendly campus hangout with kulhad chai, Maggi bowls, and board games.',
    hours: '8:00 AM – 10:30 PM',
    seatingOptions: ['Indoor', 'Outdoor'],
    services: ['Group Table', 'Study Wi-Fi'],
    image: '/images/chai-chapter.jpg',
    menu: [
      { name: 'Kulhad Masala Chai (Pot for 4)', price: 140, veg: true },
      { name: 'Cheese Corn Maggi Bowl', price: 110, veg: true },
      { name: 'Bombay Masala Grilled Sandwich', price: 130, veg: true },
      { name: 'Bun Maska & Jam', price: 75, veg: true },
      { name: 'Classic Cold Coffee', price: 120, veg: true },
    ],
  },
  {
    id: 'olive-crust',
    name: 'Olive & Crust',
    cuisine: 'Italian',
    cuisineTags: ['Italian'],
    costPerPerson: 450,
    rating: 4.6,
    reviews: 290,
    distanceKm: 1.5,
    maxSeats: 16,
    vibeBadge: 'Group Fav',
    categories: ['Birthday Outings', 'Group Hangouts'],
    description: 'Artisanal sourdough pizzas, baked pastas, and big booths made for hostel squads.',
    hours: '11:30 AM – 11:30 PM',
    seatingOptions: ['Indoor', 'Outdoor'],
    services: ['Birthday Decor', 'Cake Arrangement', 'Group Table'],
    image: '/images/photos/pizza.jpg',
    menu: [
      { name: 'Pull-Apart Garlic Bread', price: 210, veg: true },
      { name: 'Farmhouse Sourdough Pizza (12")', price: 460, veg: true },
      { name: 'Spicy Pepperoni & Chicken Pizza (12")', price: 540, veg: false },
      { name: 'Arrabbiata Penne Bake', price: 340, veg: true },
      { name: 'Classic Tiramisu Jar', price: 220, veg: true },
    ],
  },
  {
    id: 'courtyard-grill',
    name: 'The Courtyard Grill',
    cuisine: 'North Indian',
    cuisineTags: ['North Indian', 'Multi-cuisine'],
    costPerPerson: 550,
    rating: 4.5,
    reviews: 380,
    distanceKm: 1.9,
    maxSeats: 30,
    vibeBadge: 'Celebrations',
    categories: ['Group Hangouts', 'Birthday Outings'],
    description: 'Spacious courtyard restaurant with live tandoor platters and group thalis.',
    hours: '12:00 PM – 11:30 PM',
    seatingOptions: ['Outdoor', 'Indoor'],
    services: ['Birthday Decor', 'Cake Arrangement', 'Group Table'],
    image: '/images/photos/north-indian.jpg',
    menu: [
      { name: 'Tandoori Paneer Tikka Platter', price: 380, veg: true },
      { name: 'Murgh Malai Kebab', price: 440, veg: false },
      { name: 'Dal Makhani & Butter Naan Basket', price: 420, veg: true },
      { name: 'Awadhi Chicken Biryani Handi', price: 490, veg: false },
      { name: 'Hot Gulab Jamun (4 pcs)', price: 160, veg: true },
    ],
  },
  {
    id: 'crumb-cream',
    name: 'Crumb & Cream',
    cuisine: 'Café & Desserts',
    cuisineTags: ['Café', 'Continental'],
    costPerPerson: 280,
    rating: 4.6,
    reviews: 260,
    distanceKm: 1.3,
    maxSeats: 8,
    vibeBadge: 'Date Spot',
    categories: ['Date Night', 'Aesthetic Cafés'],
    description: 'Pastel dessert café known for Belgian waffles, sliders, and cozy window booths.',
    hours: '10:00 AM – 11:30 PM',
    seatingOptions: ['Indoor', 'Outdoor'],
    services: ['Cake Arrangement', 'Polaroid Corner'],
    image: '/images/crumb-cream.jpg',
    menu: [
      { name: 'Triple Chocolate Belgian Waffle', price: 220, veg: true },
      { name: 'Crispy Paneer Mini Sliders (3 pcs)', price: 260, veg: true },
      { name: 'Peri-Peri Chicken Sliders (3 pcs)', price: 290, veg: false },
      { name: 'Loaded Cheese Fries', price: 190, veg: true },
      { name: 'Belgian Dark Hot Chocolate', price: 180, veg: true },
    ],
  },
]
