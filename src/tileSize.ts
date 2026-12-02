/**
 * How long the figure is, so the stylesheet can step it down where the tile is too narrow to hold
 * it. A number has no break opportunity, so a seven-figure total at the full size spills out of
 * the accent tile's coloured band in a 180px column. Which width is too narrow is the
 * stylesheet's to say (a container query on the tile): this only counts the characters.
 */
export function tileSize(text: string): '' | 'tight' | 'tighter' {
  if (text.length >= 13) return 'tighter'
  if (text.length >= 11) return 'tight'
  return ''
}
