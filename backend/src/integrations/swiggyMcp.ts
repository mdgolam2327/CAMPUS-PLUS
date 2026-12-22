import { createHash, randomBytes } from 'node:crypto'
import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { z } from 'zod'
import type { AuthorizedTools, DiscoveryTool } from './discovery'
import { Fault } from '../domain/shared'

const host = 'https://mcp.swiggy.com'
const food = host + '/food'
export const origin = 'http://localhost:5173'
export const callback = '/v1/swiggy/callback'
const permitted: readonly DiscoveryTool[] = [
  'search_restaurants', 'search_menu', 'get_restaurant_menu',
]
const random = () => randomBytes(32).toString('base64url')
const tokens = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().positive().optional(),
})
type Tokens = z.infer<typeof tokens>

async function oauth(path: '/auth/register' | '/auth/token', body: object) {
  const response = await fetch(host + path, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const info = await response.json().catch(() => null)
    throw authorizationFailure(info?.error, info?.error_description ?? info?.message)
  }
  return response.json() as Promise<unknown>
}

// Only return known categories to Campus+. Do not echo upstream messages, codes or URLs.
export function authorizationFailure(error: unknown, description?: unknown) {
  const code = typeof error === 'string' ? error : ''
  const details = typeof description === 'string' ? description : ''
  if (/redirect.*(?:mismatch|invalid)|invalid_redirect_uri/.test(code))
    return new Fault(403, 'SWIGGY_CALLBACK', 'Swiggy rejected the callback address.')
  if (/allowlist|whitelist|approval required|not approved|not registered for/i.test(code + ' ' + details))
    return new Fault(403, 'SWIGGY_APPROVAL', 'Swiggy developer access is required.')
  if (code === 'invalid_grant')
    return new Fault(401, 'SWIGGY_EXPIRED', 'Swiggy authorization expired.')
  if (['access_denied', 'unauthorized_client', 'invalid_client'].includes(code))
    return new Fault(403, 'SWIGGY_REJECTED', 'Swiggy authorization was rejected.')
  return new Fault(503, 'SWIGGY_UNAVAILABLE', 'Swiggy authorization is unavailable.')
}

// Public native client. Swiggy documents JSON bodies for both exchange and refresh.
export async function registerClient(redirect: string) {
  const registration = await oauth('/auth/register', {
    client_name: 'Campus+ Reverse',
    redirect_uris: [redirect],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    scope: 'mcp:tools',
  })
  return z.object({ client_id: z.string().min(1) }).parse(registration).client_id
}

export function beginAuthorization(clientId: string, redirect: string) {
  const verifier = random(), state = random(), binding = random()
  const url = new URL('/auth/authorize', host)
  url.search = new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: redirect,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256', state, scope: 'mcp:tools',
  }).toString()
  return { url: url.href, verifier, state, binding }
}

export class SwiggyFood implements AuthorizedTools {
  private expires = 0
  private refresh?: Promise<void>
  private ready = false
  private closed = false
  revoked = false

  private constructor(private grant: Tokens, private readonly client: Client) {
    this.update(grant)
  }

  private update(grant: Tokens) {
    this.grant = grant
    this.expires = grant.expires_in ? Date.now() + grant.expires_in * 1000 : Infinity
  }

  private async renew() {
    if (this.refresh) return this.refresh
    this.refresh = (async () => {
      try {
        const refresh_token = this.grant.refresh_token
        if (!refresh_token) throw Error()
        const data = await oauth('/auth/token', { grant_type: 'refresh_token', refresh_token })
        this.update(tokens.parse(data))
      } catch {
        this.revoked = true
        throw Error('Reconnect Swiggy')
      }
    })()
    try { await this.refresh } finally { this.refresh = undefined }
  }

  private async request(url: string | URL, init?: RequestInit) {
    if (String(url) !== food || this.closed || this.revoked) throw Error('Unavailable')
    if (this.expires <= Date.now() + 5000) await this.renew()
    const send = () => {
      if (this.closed || this.revoked) throw Error('Unavailable')
      const headers = new Headers(init?.headers)
      headers.set('Authorization', 'Bearer ' + this.grant.access_token)
      return fetch(food, { ...init, headers, redirect: 'error' })
    }
    const previous = this.grant
    let response = await send()
    if (response.status === 401) {
      await response.body?.cancel()
      if (this.grant === previous) await this.renew()
      response = await send()
      if (response.status === 401) this.revoked = true
    }
    return response
  }

  static async connect(code: string, verifier: string, redirect: string) {
    // Demo startup does not depend on loading the MCP runtime.
    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js')
    const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js')
    const data = await oauth('/auth/token', {
      grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect,
    })
    const client = new Client({ name: 'campus-plus-reverse', version: '1.0.0' })
    const session = new SwiggyFood(tokens.parse(data), client)
    try {
      const transport = new StreamableHTTPClientTransport(new URL(food), {
        fetch: (url, init) => session.request(url, init),
      })
      const signal = AbortSignal.timeout(15000)
      await session.client.connect(transport, { signal })
      const names = new Set<string>()
      let cursor: string | undefined
      do {
        const page = await session.client.listTools({ cursor }, { signal })
        for (const tool of page.tools) names.add(tool.name)
        cursor = page.nextCursor
      } while (cursor && !permitted.every((name) => names.has(name)))
      if (!permitted.every((name) => names.has(name)))
        throw new Fault(403, 'SWIGGY_TOOLS', 'Required Swiggy Food tools are unavailable.')
      session.ready = true
      return session
    } catch (error) {
      await session.close()
      if (error instanceof Fault) throw error
      throw Error('Swiggy discovery unavailable')
    }
  }

  async call(tool: DiscoveryTool, input: Readonly<Record<string, unknown>>) {
    if (!this.ready || this.closed || this.revoked || !permitted.includes(tool))
      throw Error('Discovery tool unavailable')
    const result = await this.client.callTool(
      { name: tool, arguments: input }, undefined, { timeout: 12000 },
    )
    const data = z.record(z.string(), z.unknown()).safeParse(result.structuredContent).data
    if (result.isError || !data || data.success === false || data.error) throw Error('Tool failed')
    return data.data ?? data
  }

  async close() {
    this.closed = true
    await this.client.close().catch(() => undefined)
  }
}
