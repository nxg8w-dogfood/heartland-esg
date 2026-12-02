import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Tile } from './ui'
import { tileSize } from './tileSize'

describe('a long figure in a tile', () => {
  // A number has no break opportunity, so a seven-figure total at the full size spilled out of
  // the accent tile's coloured band in a 180px column — Heartland A/S's 1.090.992,45 tCO2e.
  it('steps down by how many characters the figure has', () => {
    expect(tileSize('0,000')).toBe('')
    expect(tileSize('9.999,999')).toBe('')
    expect(tileSize('999.999,999')).toBe('tight')
    expect(tileSize('1.090.992,450')).toBe('tighter')
    expect(tileSize('1.381.116,711')).toBe('tighter')
  })

  it('puts the step on the tile, for the stylesheet to use at the widths that need it', () => {
    expect(renderToStaticMarkup(<Tile label="Scope 3" value={1_381_116.711} accent />)).toContain('class="tile accent tighter"')
    expect(renderToStaticMarkup(<Tile label="1 — indkøb" value={0} />)).toContain('class="tile"')
  })

  it('keeps the digits together, so a figure never breaks mid-number', () => {
    const html = renderToStaticMarkup(<Tile label="Scope 3" value={1_381_116.711} />)
    expect(html).toContain('<span class="figure">1.381.116,711</span>')
  })

  it('counts the figure as it is shown, not the number behind it', () => {
    // The same value without decimals is nine characters and fits at the full size.
    const html = renderToStaticMarkup(<Tile label="Omsætning" value={1_381_116.711} decimals={0} unit="kr." />)
    expect(html).toContain('class="tile"')
    expect(html).toContain('1.381.117')
  })
})
