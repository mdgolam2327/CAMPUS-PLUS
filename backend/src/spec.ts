import { z } from 'zod'
import { actionInput, cartInput, authInput, loginInput, searchInput } from './domain/validate'
const resource = [
  'state',
  'sync',
  'session',
  'me',
  'campuses',
  'kitchens',
  'chefs',
  'menu',
  'kitchens/{id}/menu',
  'bids',
  'demands',
  'drops',
  'orders',
  'plans',
  'subscription',
  'ledger',
  'cart',
  'notifications',
  'operations',
]

const text = { type: 'string' },
  integer = { type: 'integer' },
  flag = { type: 'boolean' }
const object = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
})
const list = (items: unknown) => ({ type: 'array', items })
const ref = (model: string) => ({ $ref: '#/components/schemas/' + model })
const json = (schema: unknown) => ({ 'application/json': { schema } })
const record = { type: 'object', additionalProperties: true }
const roles = { type: 'string', enum: ['ADMIN', 'RESTAURANT', 'HOME_CHEF', 'STUDENT'] }
const schemas = {
  Error: object({ code: text, message: text, retryable: flag }),
  Actor: object({ id: integer, role: roles, kitchen: { type: ['integer', 'null'] }, demo: flag }),
  Quote: object(
    {
      subtotal: integer,
      discount: integer,
      fee: integer,
      credit: integer,
      total: integer,
      saved: integer,
      count: integer,
      passOK: flag,
      error: text,
    },
    ['subtotal', 'discount', 'fee', 'credit', 'total', 'saved', 'count', 'passOK'],
  ),
  Cart: z.toJSONSchema(cartInput),
  Order: object(
    {
      id: integer,
      stage: { type: 'integer', minimum: 0, maximum: 7 },
      item: integer,
      quantity: integer,
      quote: ref('Quote'),
      payment: object({ method: text, total: integer, credits: integer, refunded: flag }),
      pickupProof: text,
    },
    ['id', 'stage', 'quote', 'payment'],
  ),
  State: object(
    {
      revision: integer,
      now: integer,
      role: { type: 'string', enum: ['Student', 'Partner', 'Operations'] },
      student: record,
      items: list(record),
      shops: list(record),
      drops: list(record),
      demands: list(record),
      bids: list(record),
      orders: list(ref('Order')),
      notifications: list(record),
      cart: ref('Cart'),
      serverQuote: ref('Quote'),
      pass: record,
    },
    ['revision', 'now', 'role', 'shops', 'items', 'orders', 'drops', 'demands', 'bids', 'pass'],
  ),
  Result: object({ state: ref('State'), result: record, replayed: flag }),
  Match: object({
    source: { const: 'simulation' },
    request: record,
    offers: list(ref('Cart')),
    groups: list(integer),
    prices: list(object({ item: integer, total: integer })),
  }),
  Listings: object({ source: { const: 'simulation' }, results: list(record) }),
  Metrics: object({
    source: { const: 'demo' },
    totalOrders: integer,
    activeStudents: integer,
    averagePaidPaise: integer,
    averageSavedPaise: integer,
    projection: record,
  }),
}
const success: Record<string, unknown> = {
  health: object({ ok: flag, demo: flag, database: text, realtime: text }),
  session: ref('Actor'),
  state: ref('State'),
  sync: object({ revision: integer, now: integer, generation: text }),
  me: record,
  subscription: record,
  kitchens: ref('Listings'),
  menu: ref('Listings'),
  'kitchens/{id}/menu': ref('Listings'),
  orders: list(ref('Order')),
  cart: object({ cart: ref('Cart'), quote: ref('Quote') }, []),
  operations: ref('Metrics'),
  'demo/login': ref('Actor'),
  'auth/login': ref('Actor'),
  'auth/logout': object({ ok: flag }),
  'demo/reset': object({ ok: flag }),
  actions: ref('Result'),
  discovery: ref('Match'),
}
const failures = Object.fromEntries(
  Object.entries({
    400: 'Invalid request',
    401: 'Sign in required',
    403: 'Forbidden',
    404: 'Resource missing',
    409: 'Capacity, stale selection, eligibility, duplicate or price conflict',
    410: 'Expired request or pickup token',
    429: 'Login throttled',
    500: 'Internal error',
    503: 'Unavailable fixtures',
  }).map(([code, description]) => [code, { description, content: json(ref('Error')) }]),
)
const responses = (name: string) => ({
  '200': {
    description: 'Successful local operation',
    content: json(success[name] ?? list(record)),
  },
  ...failures,
})
const campusQuery = {
  name: 'campus',
  in: 'query',
  schema: { type: 'integer', minimum: 0, maximum: 5 },
}
function parameters(name: string) {
  if (name.includes('{id}')) return [{ name: 'id', in: 'path', required: true, schema: integer }]
  if (name === 'operations')
    return [
      campusQuery,
      { name: 'period', in: 'query', schema: { type: 'string', enum: ['today', 'week', 'month'] } },
      { name: 'service', in: 'query', schema: text },
    ]
  if (['kitchens', 'menu', 'chefs'].includes(name))
    return [{ name: 'q', in: 'query', schema: { type: 'string', maxLength: 100 } }]
  return name === 'state' ? [campusQuery] : []
}
const body = (model: z.ZodType) => ({
  required: true,
  content: { 'application/json': { schema: z.toJSONSchema(model) } },
})
export const spec = {
  openapi: '3.1.0',
  info: {
    title: 'Campus+ private demo API',
    version: '1.0.0',
    description:
      'Simulated commerce only. Amounts use whole INR on the CampusService wire and paise in storage. See named Paise fields for exceptions.',
  },
  servers: [{ url: 'http://127.0.0.1:4174' }],
  components: {
    schemas,
    securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'campus_session' } },
  },
  security: [{ session: [] }],
  paths: {
    '/health': {
      get: { summary: 'Local profile and transport', security: [], responses: responses('health') },
    },
    ...Object.fromEntries(
      resource.map((n) => [
        '/v1/' + n,
        {
          get: {
            summary: 'Read ' + n,
            parameters: parameters(n),
            responses: responses(n),
          },
        },
      ]),
    ),
    ...Object.fromEntries(
      Object.entries({
        'demo/login': authInput,
        'demo/reset': z.strictObject({}),
        'auth/login': loginInput,
        'auth/logout': z.strictObject({}),
        actions: actionInput,
        discovery: searchInput,
      }).map(([name, model]) => [
        '/v1/' + name,
        {
          post: {
            summary: name,
            security: name.endsWith('/login') ? [] : [{ session: [] }],
            parameters: [
              {
                name: 'X-Campus-Client',
                in: 'header',
                required: true,
                schema: { type: 'string', const: 'campus-plus' },
              },
              ...(name === 'actions'
                ? [
                    {
                      name: 'Idempotency-Key',
                      in: 'header',
                      required: true,
                      schema: {
                        type: 'string',
                        minLength: 12,
                        maxLength: 100,
                        pattern: '^[a-zA-Z0-9_-]+$',
                      },
                    },
                  ]
                : []),
            ],
            requestBody: body(model),
            responses: responses(name),
          },
        },
      ]),
    ),
  },
}
