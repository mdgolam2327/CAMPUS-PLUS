import { items, shops, points, campuses, services } from '../../data/catalog'
import type { Demo, Order } from '../../types'
export function seed(): Demo {
  const orders: Order[] = [120, 10, 62, 0, 41, 132, 51, 170].map((item, i) => {
    const meal = items.find((m) => m.id === item)!
    const fee = i % 2 ? 30 : 8,
      subtotal = meal.original,
      discount = 20,
      total = meal.price + fee
    return {
      id: 90 - i,
      campus: 0,
      point: points[i % 3],
      time: -86400 * (i + 1) + 3600 * (i % 3),
      placed: -86400 * (i + 1) + 3600 * (i % 3) - 1800,
      updated: -86400 * (i + 1),
      method: 'Demo wallet',
      service: services[i % 5],
      quantity: 1,
      item,
      note: '',
      repeat: 'Once',
      sample: true,
      stage: 6,
      quote: {
        fee,
        total,
        subtotal,
        discount,
        credit: 0,
        count: 0,
        saved: 30 - fee + discount,
        passOK: false,
      },
      payment: { method: 'Demo wallet', total, refunded: false, credits: 0 },
    }
  })
  return structuredClone({
    student: {
      name: 'Aarav Mehta',
      campus: 0,
      point: points[0],
      residence: 'Hostel',
      diet: 'Any',
      cuisines: ['Bengali', 'Hyderabadi'],
      budget: 149,
      language: 'English',
    },
    now: 0,
    next: 1000,
    shops,
    items,
    role: 'Student',
    partner: 12,
    cost: 58,
    returnPath: '/',
    prompt: '',
    orders,
    following: [],
    favorites: [],
    schedules: [],
    pass: {
      plan: 1,
      remaining: 12,
      expires: 5 * 86400,
      version: 1,
      history: ['4 meal credits used · Lunch thalis', '4 meal credits used · Rice bowls'],
    },
    notifications: [
      'Your FoodPass expires in 5 days. Use your 12 credits.',
      'Ananya’s Kitchen is taking lunch orders.',
      'A new offer landed for Chicken Biryani.',
    ].map((text, id) => ({ text, id, read: false, to: ['/pass', '/kitchen/12', '/bids/1'][id] })),
    drops: campuses.flatMap(({ id: campus }) =>
      [0, 2, 1, 12, 4, 13, 6, 3, 5, 7, 14].map((kitchen, i) => {
        const time = [4500, 3600, 5400, 3600, 4500, 6300, 7200, 4500, 14400, 21600, 25200][i]
        return {
          id: campus * 20 + i,
          kitchen,
          campus,
          point: points[[0, 1, 2, 0, 0, 3, 2, 0, 1, 0, 2][i]],
          time,
          count: [18, 12, 8, 17, 15, 5, 11, 19, 8, 6, 7][i],
          joined: false,
          paid: false,
          capacity: 25,
          cutoff: time - [3240, 1920, 3300, 1800, 2100][i % 5],
        }
      }),
    ),
    demands: campuses.flatMap(({ id: campus }) =>
      [
        'Bengali Chicken Curry',
        'Chicken Biryani',
        'Masala Dosa',
        'Rajma Rice',
        'Veg Momos',
        'Kerala Meals',
      ].map((food, i) => ({
        id: campus * 10 + i,
        campus,
        food,
        cuisine: ['Bengali', 'Hyderabadi', 'South Indian', 'Punjabi', 'Tibetan', 'Kerala'][i],
        point: points[[0, 0, 2, 2, 0, 3][i]],
        time: [3600, 4500, 5400, 7200, 21600, 6300][i],
        maxPrice: [120, 100, 90, 110, 99, 125][i],
        min: 10,
        max: 30,
        confirmed: [9, 12, 4, 8, 5, 6][i],
        count: [13, 18, 7, 11, 6, 8][i],
        joined: false,
        ordered: false,
        deadline: 1800 + 300 * i,
      })),
    ),
    bids: campuses.flatMap(({ id }) =>
      [
        [0, 41, 89],
        [1, 30, 94],
        [1, 0, 81],
        [1, 40, 77],
        [2, 10, 65],
        [3, 140, 75],
        [5, 130, 90],
      ].map(([demand, item, price], i) => ({
        id: id * 10 + i,
        demand: demand + id * 10,
        item,
        price,
        minimum: 10,
        portions: 24,
        expires: 1350 + i * 110,
      })),
    ),
  } satisfies Demo)
}
