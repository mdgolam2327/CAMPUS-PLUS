export type Role = 'Student' | 'Partner' | 'Operations'
export type PickupPoint = 'Main Gate' | 'Hostel Block A' | 'Central Library' | 'Sports Complex'
export interface Campus {
  id: number
  college: string
  name: string
  points: PickupPoint[]
}
export interface Student {
  name: string
  campus: number
  point: PickupPoint
  residence: string
  diet: string
  cuisines: string[]
  budget: number
  language: string
}
export interface Restaurant {
  id: number
  name: string
  rating: number
  cuisine: string
  capacity: number
  prep: number
  pass: boolean
}
export interface HomeChef extends Restaurant {
  chef: string
  portrait: number
  city: string
  story: string
  reviews: string[]
}
export type Kitchen = Restaurant | HomeChef
export interface MenuItem {
  id: number
  kitchen: number
  name: string
  price: number
  original: number
  image: number
  veg: boolean
  eligible: boolean
  ingredients: string
  allergens: string
  available: boolean
}
export interface Slot {
  campus: number
  point: PickupPoint
  time: number
}
export interface CampusDrop extends Slot {
  id: number
  kitchen: number
  capacity: number
  count: number
  joined: boolean
  paid: boolean
  cutoff: number
}
export interface FoodPass {
  name: string
  price: number
  meals: number
}
export interface Subscription {
  plan: number
  remaining: number
  expires: number
  pausedAt?: number
  history: string[]
  version: number
}
export interface DemandRequest extends Slot {
  id: number
  food: string
  cuisine: string
  maxPrice: number
  count: number
  min: number
  max: number
  joined: boolean
  confirmed: number
  deadline: number
  ordered: boolean
}
export interface Bid {
  confirmed?: number
  id: number
  demand: number
  item: number
  price: number
  minimum: number
  portions: number
  expires: number
}
export interface ReverseRequest {
  food: string
  cuisine: string
  home: boolean
  budget: number
  quantity: number
  point: PickupPoint
  time: number
  diet: string
}
export interface CartLine {
  item: number
  quantity: number
}
export interface Cart extends Slot {
  extras?: CartLine[]
  scheduleId?: number
  id: number
  item: number
  quantity: number
  bid?: number
  drop?: number
  limit?: number
  expires?: number
  repeat: string
  note: string
  method: Payment['method']
  service: string
}
export interface Payment {
  method: 'FoodPass' | 'Demo wallet' | 'UPI'
  total: number
  credits: number
  refunded: boolean
}
export interface Quote {
  subtotal: number
  discount: number
  fee: number
  credit: number
  total: number
  saved: number
  count: number
  passOK: boolean
  error?: string
}
export interface Order extends Cart {
  pickupProof?: string
  buyer?: number
  payment: Payment
  quote: Quote
  stage: number
  placed: number
  updated: number
  rating?: number
  review?: string
  sample?: boolean
}
export interface Notification {
  id: number
  text: string
  to: string
  read: boolean
}
export interface Demo {
  serverQuote?: Quote
  adoption?: number[]
  projections?: { sharedTripPaise: number; soloTripPaise: number; commissionBps: number }
  student: Student
  role: Role
  partner: number
  now: number
  next: number
  shops: Kitchen[]
  items: MenuItem[]
  drops: CampusDrop[]
  demands: DemandRequest[]
  bids: Bid[]
  pass: Subscription
  cart?: Cart
  orders: Order[]
  notifications: Notification[]
  following: number[]
  favorites: number[]
  schedules: Cart[]
  draft?: ReverseRequest
  prompt: string
  returnPath: string
  cost: number
}
