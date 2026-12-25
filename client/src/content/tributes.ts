/**
 * @module content/tributes
 *
 * The sacred offering shelf shown while Poseidon has swallowed the visitor's
 * voice. Each lockout draws one minor, one medium and one grand offering, plus
 * the cursed Rotten Anchovy until it has been used once.
 */
export type TributeTier = 'minor' | 'medium' | 'grand';
export type OfferingTier = TributeTier | 'forbidden';

export interface OfferingItem {
  id: string;
  label: string;
  description: string;
  tier: OfferingTier;
  icon: string;
}

export const MINOR_OFFERINGS: readonly OfferingItem[] = [
  {
    id: 'minor-mint',
    label: 'Sprig of Wild Mint',
    description: 'Cast fragrant mountain herbs into the churning foam.',
    tier: 'minor',
    icon: '🏺',
  },
  {
    id: 'minor-obol',
    label: 'Single Silver Obol',
    description: 'Offer a modest silver coin to the depths in supplication.',
    tier: 'minor',
    icon: '🏺',
  },
  {
    id: 'minor-springwater',
    label: 'Sip of Fresh Springwater',
    description: 'Pour unblemished mountain springwater upon the rocky shore.',
    tier: 'minor',
    icon: '🏺',
  },
];

export const MEDIUM_OFFERINGS: readonly OfferingItem[] = [
  {
    id: 'med-wine',
    label: 'Libation of Samian Wine',
    description: 'Pour sweet, dark wine into the churning tides with a solemn prayer.',
    tier: 'medium',
    icon: '🍷',
  },
  {
    id: 'med-blade',
    label: 'Ceremonial Obsidian Blade',
    description: 'Dedicate a carved volcanic blade to the lord of the sea floor.',
    tier: 'medium',
    icon: '🍷',
  },
  {
    id: 'med-barley',
    label: 'Braided Barley Garland',
    description: 'Cast woven barley sheaves from the harvest upon the Aegean surf.',
    tier: 'medium',
    icon: '🍷',
  },
];

export const GRAND_OFFERINGS: readonly OfferingItem[] = [
  {
    id: 'grand-trident',
    label: 'Gilded Bronze Trident',
    description: 'Forge a ceremonial three-pronged spear in tribute to the Earth-Shaker.',
    tier: 'grand',
    icon: '🐎',
  },
  {
    id: 'grand-stallion',
    label: 'Sacred White Stallion Dedication',
    description: 'Release a swift, unblemished courser upon the salt marshes of Thessaly.',
    tier: 'grand',
    icon: '🐎',
  },
  {
    id: 'grand-diadem',
    label: 'Golden Diadem of the Nereids',
    description: 'Offer an ornate sea-gold crown to the abyssal palace.',
    tier: 'grand',
    icon: '🐎',
  },
];

export const FORBIDDEN_OFFERING: OfferingItem = {
  id: 'forbidden-rotten-anchovy',
  label: 'Rotten Anchovy',
  description: 'Cast a reeking, fly-blown fish upon the sacred altar.',
  tier: 'forbidden',
  icon: '🐟',
};

export const FORBIDDEN_OFFERING_REBUKE_TEXT =
  'YOU DARE CAST FILTH UPON MY ALTAR?! I WILL TAKE YOUR VOICE. The abyss seals your throat until you crawl back with a true offering.';

export const WRATH_BLACKOUT_HEADLINE_LINES = ['HOW DARE YOU', 'MERE MORTAL'] as const;

export const TRIBUTE_ACCEPTANCE_TEXT: Readonly<Record<TributeTier, string>> = {
  minor:
    'A modest gift for the sovereign of the seas. Consecrated mountain water cools the coastal rage, yet a sliver of favor is fragile. The ocean gates stir open. Speak with care, mortal, for the depths are still restless.',
  medium:
    'The sweet wine and sacred libations mingle with the salt brine. The whitecaps recede and the tempest settles into tranquil swells. The ocean gates stand open. Speak with reverent clarity.',
  grand:
    'The abyssal depths roar in majestic approval! The sacred stallion plunges into the foaming surge, honoring the ancient pacts of the sea. The tempests cease and tranquil glass covers the Aegean. Speak, mortal, for my favor is absolute.',
};

/** A fresh shelf: one random offering per tier, plus the cursed fish until used. */
export function getRandomOfferings(forbiddenOfferingUsed = false): OfferingItem[] {
  const pick = (items: readonly OfferingItem[]) =>
    items[Math.floor(Math.random() * items.length)] ?? items[0]!;
  const shelf = [pick(MINOR_OFFERINGS), pick(MEDIUM_OFFERINGS), pick(GRAND_OFFERINGS)];
  return forbiddenOfferingUsed ? shelf : [...shelf, FORBIDDEN_OFFERING];
}
