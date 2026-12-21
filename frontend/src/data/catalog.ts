import type { Campus, FoodPass, Kitchen, MenuItem, PickupPoint } from '../types'
export const points: PickupPoint[] = [
  'Main Gate',
  'Hostel Block A',
  'Central Library',
  'Sports Complex',
]
export const campuses: Campus[] = [
  'Lakeside Institute',
  'Eastbridge College',
  'Sahyadri Academy',
].flatMap((college, i) =>
  ['City', 'North'].map((name, j) => ({ college, id: i * 2 + j, name: name + ' Campus', points })),
)
export const cuisines = [
  'Bengali',
  'South Indian',
  'North Indian',
  'Punjabi',
  'Gujarati',
  'Maharashtrian',
  'Assamese',
  'Odia',
  'Kerala',
  'Hyderabadi',
]
export const plans: FoodPass[] = [
  { name: 'Starter Pass', price: 899, meals: 10 },
  { name: 'Student Pass', price: 1699, meals: 20 },
  { name: 'Campus Max', price: 2399, meals: 30 },
]
export const services = ['CampusDrop', 'FoodPass', 'CampusBid', 'GharKaKhana', 'Reverse']
export const routes = ['/drops', '/pass', '/bids', '/chefs', '/reverse']
export const stages = [
  'Awaiting confirmation',
  'Confirmed',
  'Preparing',
  'Ready for pickup by delivery partner',
  'Out for delivery',
  'Arrived at campus',
  'Collected',
  'Cancelled',
]
const chefs = [
  [
    'Ananya Sen',
    'Kolkata',
    'Bengali',
    'I cook my grandmother’s Sunday chicken curry in small batches, with potatoes that soak up every bit of the gravy.',
  ],
  [
    'Meera Nair',
    'Kochi',
    'Kerala',
    'I send a little of my coastal home to campus, with fresh coconut, curry leaves and seasonal vegetables.',
  ],
  [
    'Simran Kaur',
    'Amritsar',
    'Punjabi',
    'I start soaking the rajma the night before, just like we do for family lunches.',
  ],
  [
    'Lata Rao',
    'Chennai',
    'South Indian',
    'My stone grinder is the first thing you hear each morning. Every dosa starts with fresh batter.',
  ],
  [
    'Rekha Shah',
    'Surat',
    'Gujarati',
    'I pack soft rotis and a changing vegetable sabzi in the style of my family’s lunch boxes.',
  ],
  [
    'Pranav Das',
    'Guwahati',
    'Assamese',
    'I cook light, tangy curries with fresh herbs from our terrace garden.',
  ],
  [
    'Namita Patnaik',
    'Cuttack',
    'Odia',
    'My home kitchen serves the dal and vegetables I missed most during my own college years.',
  ],
  [
    'Sanjay Kale',
    'Pune',
    'Maharashtrian',
    'I make simple rice plates with slow-cooked dal and a fiery tempering on the side.',
  ],
]
const restaurants = [
  'Biryani House',
  'Dosa District',
  'The Burger Yard',
  'Royal Biryani',
  'Spice Kitchen',
  'Slice Society',
  'Punjab Junction',
  'Momo Lane',
  'Roll Station',
  'Wok Republic',
  'Thali & Co.',
  'Rice Bowl Club',
]
export const shops: Kitchen[] = [
  ...restaurants,
  ...chefs.map((c) => c[0].split(' ')[0] + '’s Kitchen'),
].map((name, id) => {
  const base = {
    id,
    name,
    rating: [4.6, 4.7, 4.5, 4.3, 4.4, 4.8, 4.5][id % 7],
    capacity: id < 12 ? 80 : 40,
    prep: 16 + (id % 5) * 2,
    pass: true,
    cuisine: [
      'Hyderabadi',
      'South Indian',
      'American',
      'Hyderabadi',
      'North Indian',
      'Italian',
      'Punjabi',
      'Tibetan',
      'North Indian',
      'Chinese',
      'Gujarati',
      'North Indian',
    ][id],
  }
  if (id < 12) return base
  const [chef, city, cuisine, story] = chefs[id - 12]
  return {
    ...base,
    chef,
    city,
    cuisine,
    story,
    portrait: id - 12,
    rating: id === 12 ? 4.9 : base.rating,
    reviews: [
      'The ' + city + ' flavours reminded me of home.',
      'Packed neatly and ready right after class.',
    ],
  }
})
const recipes: [string, number, number, string, string][] = [
  ['Chicken Biryani', 89, 0, 'Chicken, basmati rice, fried onion, mint', 'Milk'],
  ['Bengali Chicken Curry', 109, 1, 'Chicken, potato, mustard oil, tomato, rice', 'Mustard'],
  ['Masala Dosa', 65, 2, 'Rice, urad dal, potato, chutney', 'Mustard, coconut'],
  ['Paneer Butter Masala', 115, 3, 'Paneer, tomato, cream, butter', 'Milk, cashews'],
  ['Roti Sabzi', 75, 4, 'Wheat, seasonal vegetables, dal', 'Wheat'],
  ['Crispy Chicken Burger', 99, 5, 'Chicken, bun, lettuce, mayonnaise', 'Wheat, egg'],
  ['Margherita Pizza', 139, 6, 'Flour, mozzarella, tomato, basil', 'Milk, wheat'],
  ['Dal Chawal', 59, 7, 'Rice, lentils, cumin, ghee', 'Milk'],
  ['Macher Jhol', 115, 8, 'Fish, potato, turmeric, mustard', 'Fish, mustard'],
  ['Aloo Posto', 85, 9, 'Potato, poppy seeds, mustard oil', 'Mustard'],
  ['Rajma Rice', 85, 10, 'Red beans, rice, ghee, ginger', 'Milk'],
  ['Kerala Meals', 95, 11, 'Rice, avial, sambar, coconut', 'Coconut, mustard'],
  ['Aloo Paratha', 69, 12, 'Wheat, potato, ghee, curd', 'Milk, wheat'],
  ['Veg Momos', 69, 13, 'Flour, cabbage, garlic, soy sauce', 'Wheat, soy'],
  ['Hakka Noodles', 89, 14, 'Noodles, peppers, soy sauce', 'Wheat, soy'],
  ['Paneer Kathi Roll', 79, 15, 'Wheat, paneer, onion, chutney', 'Milk, wheat'],
]
const menus = [
  [0, 3, 4],
  [2, 7, 11],
  [5, 15, 6],
  [0, 3, 7],
  [0, 1, 3, 10],
  [6, 5, 15],
  [3, 12, 10],
  [13, 14, 15],
  [15, 12, 5],
  [14, 13, 15],
  [4, 7, 10],
  [10, 0, 7],
  [1, 8, 9, 7, 4],
  [11, 8, 2],
  [10, 12, 3],
  [2, 11, 7],
  [4, 7, 12],
  [8, 1, 7],
  [7, 4, 8],
  [4, 7, 12],
]
export const items: MenuItem[] = menus.flatMap((menu, kitchen) =>
  menu.map((r, i) => {
    const [baseName, basePrice, image, baseIngredients, allergens] = recipes[r]
    let name = baseName,
      price = basePrice,
      ingredients = baseIngredients
    if (kitchen === 15 && r === 11) name = 'South Indian Meals'
    if (kitchen === 12 && r === 4) {
      name = 'Homemade Chicken Thali'
      ingredients += ', chicken'
    }
    if (kitchen === 17 && r === 1) name = 'Homestyle Chicken Curry'
    if (kitchen === 17 && r === 8) name = 'Masor Tenga'
    if (kitchen === 18 && r === 8) name = 'Machha Besara'
    price += kitchen < 12 ? (kitchen % 4) * 3 : 0
    return {
      id: kitchen * 10 + i,
      name,
      price,
      original: price + 20,
      kitchen,
      image,
      ingredients,
      allergens,
      veg: !/chicken|fish/i.test(ingredients),
      eligible: price <= 120 && ![5, 6, 13, 14].includes(image),
      available: true,
    }
  }),
)
export const itemById = (menu: MenuItem[], id: number) => menu.find((m) => m.id === id)!
export const prompts = [
  'I want homemade Bengali chicken curry under ₹120.',
  'I want biryani under 100 rupees.',
  'Mujhe 100 rupaye ke andar biryani chahiye.',
  'Ami 100 takar moddhe biryani chai.',
]
