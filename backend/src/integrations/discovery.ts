import type { MenuItem, Restaurant, ReverseRequest } from '../domain/shared'
import { contains } from '../domain/shared'
import { searchInput } from '../domain/validate'
// Only the three discovery capabilities documented by Swiggy Food are permitted.
// A host with separately authorized tools supplies the validated tool inputs.
export type DiscoveryTool = 'search_restaurants' | 'search_menu' | 'get_restaurant_menu'
export interface AuthorizedTools {
  call(tool: DiscoveryTool, input: Readonly<Record<string, unknown>>): Promise<unknown>
}
export class DiscoveryAdapter {
  constructor(private authorized?: AuthorizedTools) {}
  async discover(
    tool: DiscoveryTool,
    input: Record<string, unknown>,
    catalog: { shops: Restaurant[]; items: MenuItem[] },
    term: string,
  ) {
    if (this.authorized)
      return { source: 'swiggy' as const, raw: await this.authorized.call(tool, input) }
    return {
      source: 'simulation' as const,
      results:
        tool === 'search_restaurants'
          ? catalog.shops.filter((k) => contains(k.name + ' ' + k.cuisine, term))
          : catalog.items.filter((m) => m.available && contains(m.name, term)),
    }
  }
}
export interface LanguageProvider {
  extract(prompt: string): Promise<unknown>
}
export async function interpret(
  provider: LanguageProvider,
  prompt: string,
): Promise<ReverseRequest> {
  const candidate = searchInput.parse(await provider.extract(prompt))
  if ('prompt' in candidate) throw Error('Structured preferences required')
  return candidate
}
