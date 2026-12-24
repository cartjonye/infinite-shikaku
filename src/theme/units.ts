/**
 * What one board cell is called when a size is shown. A theme names its unit by id;
 * the words are in the language files (src/i18n/languages) as "unit.<id>", with their
 * plural forms: "1 room", "36 rooms". Units name the cell, not the piece, which covers
 * several. Keep words to 8 letters or fewer: they sit in small pills and in the big
 * score on the results sheet.
 */
export const UNITS = [
  'm2',
  'tiles',
  'cubes',
  'rooms',
  'squares',
  'pixels',
  /** tatami: Japanese rooms are measured in mats */
  'mats',
  'blocks',
] as const;

export type UnitId = (typeof UNITS)[number];
