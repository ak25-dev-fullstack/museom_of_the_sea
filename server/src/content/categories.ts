/**
 * @module content/categories
 *
 * The 17 event categories used in the changing sea research data (`events.csv`, "Category"
 * column). The import script rejects any other value, and the exhibit and lexicon schemas only
 * accept these names, so a typo in content can't silently match nothing.
 */
import { z } from 'zod';

/** Every category name, exactly as written in `events.csv`. */
export const CATEGORIES = [
  'Courts & legal action',
  'Drought & water scarcity',
  'Ecosystems, health & society',
  'El Niño / La Niña',
  'Energy transition & finance',
  'Flood, rain & landslide',
  'Global temperature & climate records',
  'Greenhouse gases & emissions',
  'Heatwave & heat record',
  'Ocean, coral & marine life',
  'Policy, diplomacy & COP summits',
  'Science, reports & attribution',
  'Sea ice, glaciers & polar',
  'Sea level & coasts',
  'Storm, cold & winter weather',
  'Tropical cyclone (hurricane/typhoon/cyclone)',
  'Wildfire',
] as const;

/** One of the 17 category names. */
export type Category = (typeof CATEGORIES)[number];

/** Zod schema accepting only a real category name. */
export const categorySchema = z.enum(CATEGORIES);

/**
 * Checks whether a string is a real category name.
 *
 * @param value - Any string, e.g. a CSV cell.
 * @returns `true` if it is one of {@link CATEGORIES}.
 */
export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}
