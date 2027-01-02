/**
 * @module content/creaturePictures
 *
 * The picture of each creature, by the id of its entry in
 * `server/src/data/mythological-creatures.json`. The files are in
 * `client/public/images/creatures/`, and CREDITS.md there has the full sources.
 */

/** A picture that pops up when Poseidon talks about a creature. */
export interface CreaturePicture {
  src: string;
  /** The creature's name, shown as the heading. */
  name: string;
  /** What the picture shows, for visitors who cannot see it. */
  alt: string;
  /** What the picture is: the artist, title and date. */
  caption: string;
  /** The photographer, when the photo has to be credited. */
  credit?: { text: string; href: string };
}

type PictureText = Omit<CreaturePicture, 'src'>;

const PICTURES: Readonly<Record<string, PictureText>> = {
  creature_polyphemus: {
    name: 'Polyphemus',
    alt: 'A giant on the rocks lifts a boulder to throw at a boat full of rowers.',
    caption: 'Arnold Böcklin, Odysseus and Polyphemus, 1896',
  },
  creature_pegasus: {
    name: 'Pegasus',
    alt: 'A dark charcoal drawing of a winged horse with Bellerophon at its side.',
    caption: 'Odilon Redon, Pegasus and Bellerophon, about 1888',
  },
  creature_scylla: {
    name: 'Scylla',
    alt: 'A woman with a sea monster’s tail raises a sword, with dogs growing from her waist.',
    caption: 'Greek vase, 450–425 BC, Louvre',
  },
  creature_charybdis: {
    name: 'Charybdis',
    alt: 'Boats and wreckage circle down the walls of a huge black whirlpool.',
    caption: 'A whirlpool by Harry Clarke, for a story by Edgar Allan Poe',
  },
  creature_chrysaor: {
    name: 'Chrysaor',
    alt: 'Chrysaor and Pegasus rise from Medusa’s neck as Perseus stands by with her head.',
    caption: 'Edward Burne-Jones, The Birth of Pegasus and Chrysaor, about 1876–1885',
  },
  creature_hippocampus: {
    name: 'The hippocampus',
    alt: 'Neptune rides a chariot pulled by horses with the tails of sea serpents.',
    caption: 'Roman mosaic, Sousse Archaeological Museum',
  },
  creature_trojan_cetus: {
    name: 'The Trojan sea monster',
    alt: 'Hercules swings his club at a sea monster while Hesione sits chained to a rock.',
    caption: 'Workshop of Bernard Picart, Hercules and Hesione, 1713–1719',
  },
  creature_sirens: {
    name: 'The Sirens',
    alt: 'Birds with women’s faces fly around Odysseus, who is tied to the mast of his ship.',
    caption: 'John William Waterhouse, Ulysses and the Sirens, 1891',
  },
  creature_minotaur: {
    name: 'The Minotaur',
    alt: 'The Minotaur, a man with a bull’s head, leans on a wall and looks out to sea.',
    caption: 'George Frederic Watts, The Minotaur, 1885',
  },
  creature_medusa: {
    name: 'Medusa',
    alt: 'Medusa’s severed head, screaming, with live snakes for hair.',
    caption: 'Caravaggio, Medusa, Uffizi',
  },
  creature_cretan_bull: {
    name: 'The Cretan Bull',
    alt: 'Heracles crouches over a huge black bull and ties it with a rope.',
    caption: 'Greek vase, about 510 BC, Munich',
  },
  creature_ethiopian_cetus: {
    name: 'The Ethiopian sea monster',
    alt: 'Perseus stands on the back of a tusked sea monster, with crowds on the shore.',
    caption: 'Piero di Cosimo, Perseus Freeing Andromeda, about 1510–1515',
  },
  creature_bull_of_hippolytus: {
    name: 'The bull from the sea',
    alt: 'A bull bursts from the waves and terrifies the horses of Hippolytus, who has fallen.',
    caption: 'Charles Nicolas Cochin, The Death of Hippolytus, 1735',
  },
  creature_arion: {
    name: 'Arion',
    alt: 'A white horse rears under a dark sky split by lightning.',
    caption: 'A horse by Eugène Delacroix, 1825–1829, in place of Arion',
  },
  creature_golden_ram: {
    name: 'The golden ram',
    alt: 'Phrixus rides the ram over the sea and reaches for Helle, who has fallen in.',
    caption: 'Drawing from 1902 of a wall painting in Pompeii',
  },
  creature_delphin: {
    name: 'Delphin',
    alt: 'Two blue dolphins swim among small fish.',
    caption: 'Dolphin fresco from the palace of Knossos, Crete',
  },
  creature_balius_and_xanthus: {
    name: 'Balius and Xanthus',
    alt: 'A man struggles to hold two powerful horses, one of them rearing.',
    caption: 'Henri Regnault, Automedon with the Horses of Achilles, 1868',
  },
  creature_pelops_horses: {
    name: 'The horses of Pelops',
    alt: 'Pelops and Hippodamia race in a chariot behind galloping horses.',
    caption: 'Roman terracotta plaque, 27 BC–AD 68, The Met',
  },
  creature_first_horse: {
    name: 'The first horse',
    alt: 'Neptune raises his trident as a white horse rears up beside him.',
    caption: 'Jacob Jordaens, Neptune Creating the Horse, 1645',
  },
  creature_antaeus: {
    name: 'Antaeus',
    alt: 'Heracles locks his arms around the bearded giant Antaeus as they wrestle.',
    caption: 'Greek vase, 515–510 BC, Louvre',
    credit: {
      text: 'Photo: Jastrow, CC BY 3.0, cropped',
      href: 'https://commons.wikimedia.org/wiki/File:Herakles_Antaios_Louvre_G103_n2.jpg',
    },
  },
  creature_aloadae: {
    name: 'The Aloadae',
    alt: 'The giant twins Otus and Ephialtes sit holding Ares, who lies chained at their feet.',
    caption: 'Tommaso Piroli after John Flaxman, 1795',
    credit: {
      text: 'Foto H.-P.Haack',
      href: 'https://commons.wikimedia.org/wiki/File:(8)_Flaxman_Ilias_Kupferstich_1795,_Zeichnung_1793,_185_x_251_mm.jpg',
    },
  },
  creature_orion: {
    name: 'Orion',
    alt: 'Orion kneels with a raised club and a lion skin, drawn over the stars that form him.',
    caption: 'Sidney Hall, Urania’s Mirror, 1825',
  },
  creature_polybotes: {
    name: 'Polybotes',
    alt: 'Poseidon drives his spear at the giant Polybotes, who falls behind his shield.',
    caption: 'Greek vase, about 475–470 BC, Paris',
  },
  creature_laestrygonians: {
    name: 'The Laestrygonians',
    alt: 'Giants on the shore hurl rocks at ships trapped in a harbour.',
    caption: 'Roman wall painting, about 60–40 BC, Vatican',
  },
  creature_amycus: {
    name: 'Amycus',
    alt: 'The defeated king Amycus kneels, tied to a rock, between Castor and Pollux.',
    caption: 'Greek vase from southern Italy, 420–400 BC, Paris',
  },
  creature_geryon: {
    name: 'Geryon',
    alt: 'Heracles fights Geryon, whose three bodies stand together behind their shields.',
    caption: 'Greek vase, about 540 BC, Louvre',
  },
  creature_nereids: {
    name: 'The Nereids',
    alt: 'The Nereid Galatea rides a shell pulled by dolphins, among sea nymphs and Tritons.',
    caption: 'Raphael, The Triumph of Galatea, about 1511',
  },
  creature_glaucus: {
    name: 'Glaucus',
    alt: 'Glaucus, bearded and fish-tailed, looks up from the sea at Scylla on a rock.',
    caption: 'Jacques Dumont le Romain, Glaucus and Scylla',
  },
  creature_serpents_of_laocoon: {
    name: 'The serpents of Laocoön',
    alt: 'A marble statue of Laocoön and his two sons caught in the coils of sea serpents.',
    caption: 'Laocoön and His Sons, Vatican Museums',
  },
};

/** The ids of the entries that have a picture. */
export const PICTURED_ENTRY_IDS: readonly string[] = Object.keys(PICTURES);

/**
 * Finds the picture of a museum entry.
 *
 * @param entryId - The entry the reply came from, if any.
 * @returns The picture, or null for a god, an event or a reply that is not from an entry.
 */
export function findCreaturePicture(entryId: string | undefined): CreaturePicture | null {
  if (entryId === undefined || !Object.hasOwn(PICTURES, entryId)) return null;
  const text = PICTURES[entryId];
  return text ? { src: `/images/creatures/${entryId}.jpg`, ...text } : null;
}
