/**
 * What one board cell is called when a size is shown. A theme names its unit by id;
 * the words live only here, as [one, many]: "1 room", "36 rooms". Units name the cell,
 * not the piece, which covers several. Keep words to 8 letters or fewer: they sit in
 * small pills and in the big score on the results sheet.
 */
export const UNITS = {
  m2: ['m²', 'm²'],
  tiles: ['tile', 'tiles'],
  cubes: ['cube', 'cubes'],
  rooms: ['room', 'rooms'],
  squares: ['square', 'squares'],
  pixels: ['pixel', 'pixels'],
  /** tatami: Japanese rooms are measured in mats */
  mats: ['mat', 'mats'],
  blocks: ['block', 'blocks'],
} as const satisfies Record<string, readonly [one: string, many: string]>;

export type UnitId = keyof typeof UNITS;
