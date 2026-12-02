import { describe, expect, it } from 'vitest'
import { cat15Href, cat15TabFromHash, cat15Tabs, scope3SubpageFromHash } from './subpages'

describe('kategori 15 tabs', () => {
  it('has Investeringer at the category page\'s own address and Import beside it', () => {
    expect(cat15Tabs.map((t) => t.label)).toEqual(['Investeringer', 'Import'])
    expect(cat15Tabs.map((t) => cat15Href(t.id)))
      .toEqual(['#/scope3/kategori-15', '#/scope3/kategori-15/import'])
  })

  it('reads the tab from the address, falling back to the investments', () => {
    expect(cat15TabFromHash('#/scope3/kategori-15/import')).toBe('import')
    expect(cat15TabFromHash('#/scope3/kategori-15')).toBe('investeringer')
    expect(cat15TabFromHash('#/scope3/kategori-15/ukendt')).toBe('investeringer')
  })

  it('ignores a third segment under another category, so no page shows kategori 15\'s import', () => {
    // Kategori 5 has an import of its own; its address must not open this tab.
    expect(cat15TabFromHash('#/scope3/kategori-5/import')).toBe('investeringer')
    expect(cat15TabFromHash('#/scope3')).toBe('investeringer')
  })

  it('leaves the category page itself unchanged by the tab', () => {
    expect(scope3SubpageFromHash('#/scope3/kategori-15/import')).toBe('kategori-15')
  })
})
