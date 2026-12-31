/**
 * @module content/familyTree
 *
 * Everyone in Poseidon's family tree, by the name the server uses for them (`FamilyTreeFocus`).
 * The previous and next buttons on a card follow the order here. Where each person stands in the
 * tree is in `components/familyTreeLayout.ts`. The pictures are in
 * `client/public/images/family-tree/`, and each one is credited on its card.
 */
import type { FamilyTreeFocus } from '@museum/shared';
import type { ChatMode } from '../types/museumOfTheSea';

/** Someone in the tree: Poseidon himself, or a relative the tree can open on. */
export type RelativeId = 'poseidon' | Exclude<FamilyTreeFocus, 'everyone'>;

export interface Relative {
  name: string;
  /** What they are to Poseidon, shown under the name in the tree. */
  relation: string;
  /** Who they are, shown under the name on the card. */
  role: string;
  /** The colour of their picture, used for their name and role. */
  colour: string;
  /** What Poseidon says about them. Immersion Mode only. */
  quote: string;
  /** Their story, one string for each paragraph. */
  story: readonly string[];
  parents?: readonly RelativeId[];
  /** A parent who is not in the tree. */
  otherParent?: string;
  partner?: RelativeId;
  children?: readonly RelativeId[];
  /** Children who are not in the tree. */
  otherChildren?: string;
  /** The ancient texts the story comes from. Learning Mode only. */
  source: string;
  /** What the picture is: the artist, title and date. */
  picture: string;
}

const FOLDER = '/images/family-tree';

/** Seven gods in a storm, Poseidon among them. */
export const FAMILY_PICTURE = `${FOLDER}/hall.webp`;

export const portraitOf = (id: RelativeId) => `${FOLDER}/portraits/${id}.webp`;

export const FAMILY_TREE_COPY = {
  label: 'Poseidon’s family tree',
  title: 'Poseidon’s family',
  hint: {
    immersion: 'Choose anyone to hear what Poseidon has to say about them.',
    learning: 'Choose anyone to read their story and where it comes from.',
  } satisfies Record<ChatMode, string>,
  close: 'Back to the chat',
} as const;

export const RELATIVES: Readonly<Record<RelativeId, Relative>> = {
  kronos: {
    name: 'Kronos',
    relation: 'Father',
    role: 'King of the Titans',
    colour: '#e6b673',
    quote: 'My first home was my father’s belly. I do not visit him.',
    story: [
      'Kronos overthrew his own father, Ouranos, and feared a child of his would do the same. So he swallowed his children as they were born, Poseidon among them.',
      'Zeus, the one who escaped, forced him to bring the others back up. The gods then beat the Titans in a ten-year war.',
    ],
    partner: 'rhea',
    children: ['hestia', 'demeter', 'hera', 'hades', 'poseidon', 'zeus'],
    source: 'Hesiod, Theogony',
    picture:
      'Giovanni Francesco Romanelli, Chronos and his child, 17th century. Painters often merged Kronos with Chronos, Father Time.',
  },
  rhea: {
    name: 'Rhea',
    relation: 'Mother',
    role: 'Titan mother of the gods',
    colour: '#f0c08c',
    quote: 'She wrapped a stone in cloth and my father swallowed it whole. Never doubt a mother.',
    story: [
      'Rhea bore six children and saw five of them swallowed. When Zeus was born she hid him in Crete and handed Kronos a stone in baby clothes instead.',
      'The Arcadians told it differently: they said she saved Poseidon too, hiding him among lambs and giving Kronos a foal to swallow.',
    ],
    partner: 'kronos',
    children: ['hestia', 'demeter', 'hera', 'hades', 'poseidon', 'zeus'],
    source: 'Hesiod, Theogony; Pausanias, Description of Greece 8.8',
    picture: 'Luca Giordano, Cybele, 17th century. Cybele was widely identified with Rhea.',
  },
  hestia: {
    name: 'Hestia',
    relation: 'Eldest sister',
    role: 'Goddess of the hearth',
    colour: '#ffa65c',
    quote: 'The quietest of us. Even I lower my voice at her hearth.',
    story: [
      'Hestia was the first-born of the six, and the first to be swallowed.',
      'Both Poseidon and Apollo asked to marry her. She refused them and swore never to marry, so Zeus gave her a place of honour at the centre of every home.',
    ],
    parents: ['kronos', 'rhea'],
    source: 'Hesiod, Theogony; Homeric Hymn to Aphrodite',
    picture: 'The Giustiniani Hestia, a Roman statue after a Greek original of about 460 BC.',
  },
  demeter: {
    name: 'Demeter',
    relation: 'Sister',
    role: 'Goddess of the harvest',
    colour: '#f0cf70',
    quote:
      'Our history is not a tale for mortal entertainment. Ask me about the horse Arion instead.',
    story: [
      'When Hades carried off her daughter Persephone, Demeter let every crop on earth fail until she was given back for part of each year.',
      'An Arcadian myth says Poseidon pursued her against her will, even after she changed into a mare to escape him. She became the mother of Arion, an immortal horse.',
    ],
    parents: ['kronos', 'rhea'],
    otherChildren: 'Persephone, with Zeus. Arion, with Poseidon.',
    source: 'Homeric Hymn to Demeter; Pausanias, Description of Greece 8.25',
    picture: 'Evelyn De Morgan, Demeter Mourning for Persephone, 1906.',
  },
  hades: {
    name: 'Hades',
    relation: 'Brother',
    role: 'King of the underworld',
    colour: '#a99bea',
    quote: 'He drew the dead and I drew the deep. Neither of us gives much back.',
    story: [
      'After the Titans fell, the three brothers drew lots for the world. Zeus won the sky, Poseidon the sea and Hades the underworld.',
      'The earth and Mount Olympus were left for all three to share.',
    ],
    parents: ['kronos', 'rhea'],
    source: 'Homer, Iliad 15; Apollodorus, Library 1.2',
    picture: 'Agostino Carracci, Pluto, 1592. Pluto is another name for Hades.',
  },
  poseidon: {
    name: 'Poseidon',
    relation: 'God of the sea',
    role: 'Lord of the sea, earthquakes and horses',
    colour: '#4fb7dc',
    quote: 'Come closer, mortal. Meet those who made me, and those I made.',
    story: [
      'Poseidon was the fifth of six children, swallowed at birth by his father Kronos and freed by his youngest brother, Zeus. When the world was shared out, the sea fell to him.',
      'Ancient writers gave him dozens of children: gods, heroes, monsters and horses. This tree shows four of the best known.',
    ],
    parents: ['kronos', 'rhea'],
    partner: 'amphitrite',
    children: ['triton', 'pegasus', 'polyphemus', 'theseus'],
    otherChildren: 'Also told of: Rhode, Benthesikyme, Chrysaor, Arion, Orion and Antaeus.',
    source: 'Hesiod, Theogony; Homer, Iliad 15',
    picture: 'Olympian Gods: Storm and Myth, project artwork.',
  },
  hera: {
    name: 'Hera',
    relation: 'Sister',
    role: 'Queen of the gods, goddess of marriage',
    colour: '#b9bfe0',
    quote: 'She beat me for the city of Argos. I took back its rivers.',
    story: [
      'Hera is both sister and wife to Zeus. She and Poseidon once competed to be patron of Argos. The river gods chose Hera, so Poseidon dried up their water.',
      'They could be allies too. Homer says Hera, Poseidon and Athena once plotted to tie Zeus up in chains.',
    ],
    parents: ['kronos', 'rhea'],
    partner: 'zeus',
    children: ['ares'],
    source: 'Homer, Iliad 1; Pausanias, Description of Greece 2.15',
    picture: 'Olympian Gods: Storm and Myth, project artwork.',
  },
  zeus: {
    name: 'Zeus',
    relation: 'Youngest brother',
    role: 'King of the gods, ruler of the sky',
    colour: '#ffc75a',
    quote: 'He rules the sky and calls himself king. Let him try ruling a wave.',
    story: [
      'Zeus was the only child Kronos did not swallow. He grew up in hiding, came back and freed his brothers and sisters.',
      'In the Iliad, Zeus orders Poseidon off the battlefield at Troy. Poseidon goes, but not before saying that the two of them are equals.',
    ],
    parents: ['kronos', 'rhea'],
    partner: 'hera',
    children: ['athena', 'ares', 'apollo', 'artemis'],
    source: 'Hesiod, Theogony; Homer, Iliad 15',
    picture: 'Olympian Gods: Storm and Myth, project artwork.',
  },
  amphitrite: {
    name: 'Amphitrite',
    relation: 'Wife',
    role: 'Queen of the sea',
    colour: '#8fe3ea',
    quote: 'She said no at first. A dolphin spoke for me better than I did.',
    story: [
      'Amphitrite was a sea nymph, a daughter of Nereus. When Poseidon wanted to marry her she fled and hid.',
      'A dolphin found her and talked her round. Poseidon thanked it by setting a dolphin among the stars, where the constellation Delphinus still swims.',
    ],
    partner: 'poseidon',
    children: ['triton'],
    otherChildren: 'Also: Two daughters, Rhode and Benthesikyme.',
    source: 'Hesiod, Theogony; Eratosthenes, Constellations',
    picture: 'Werner van den Valckert, Amphitrite, 1619.',
  },
  medusa: {
    name: 'Medusa',
    relation: 'Gorgon',
    role: 'The one mortal Gorgon',
    colour: '#8fdba6',
    quote: 'Her story does me no honour. Our son, at least, flew free.',
    story: [
      'Medusa was the only one of the three Gorgon sisters who could die. When Perseus cut off her head, her children by Poseidon sprang out: Pegasus and the warrior Chrysaor.',
      'The Roman poet Ovid made it darker. In his version Poseidon assaulted her in Athena’s temple, and it was Medusa who was punished with snakes for hair.',
    ],
    children: ['pegasus'],
    otherChildren: 'Also: Chrysaor, twin of Pegasus.',
    source: 'Hesiod, Theogony; Ovid, Metamorphoses 4',
    picture: 'Carlos Schwabe, Medusa, 1895.',
  },
  thoosa: {
    name: 'Thoosa',
    relation: 'Sea nymph',
    role: 'Daughter of Phorcys, an old god of the sea',
    colour: '#7fcbd8',
    quote: 'Homer gave her a few words. The sea remembers more.',
    story: [
      'Thoosa met Poseidon in the hollow caves of the sea, and their son was the Cyclops Polyphemus.',
      'That is nearly all the ancient writers say about her. We found no painting of her, so the sea stands in for her here.',
    ],
    children: ['polyphemus'],
    source: 'Homer, Odyssey 1',
    picture: 'Waves from Olympian Gods: Storm and Myth, project artwork.',
  },
  aethra: {
    name: 'Aethra',
    relation: 'Princess',
    role: 'Princess of Troezen',
    colour: '#eba9b4',
    quote: 'She raised our son on land and taught him to be patient. He did not get that from me.',
    story: [
      'Aethra was with both King Aegeus of Athens and Poseidon on the same night, so her son Theseus was said to have two fathers, one mortal and one divine.',
      'When he was old enough she showed him the rock where Aegeus had hidden a sword and sandals for him to find.',
    ],
    children: ['theseus'],
    source: 'Apollodorus, Library 3.15; Plutarch, Life of Theseus',
    picture:
      'Nicolas-Guy Brenet, Aethra Showing her Son Theseus the Place Where his Father had Hidden his Arms, 18th century.',
  },
  triton: {
    name: 'Triton',
    relation: 'Son',
    role: 'Herald of the sea',
    colour: '#86cfe4',
    quote: 'When he sounds his shell, even my storms listen.',
    story: [
      'Triton is a merman, a man above the waist and a fish below. He lives with his parents in a golden house under the sea.',
      'He blows a conch shell to raise the waves or to calm them. Ovid has him call the waters home after the great flood.',
    ],
    parents: ['poseidon', 'amphitrite'],
    source: 'Hesiod, Theogony; Ovid, Metamorphoses 1',
    picture: 'Arnold Böcklin, Triton and Nereid, 1877.',
  },
  pegasus: {
    name: 'Pegasus',
    relation: 'Son',
    role: 'The winged horse',
    colour: '#d5e6f8',
    quote: 'I am the god of horses. One of mine learned to fly.',
    story: [
      'Pegasus sprang from Medusa’s neck when Perseus beheaded her. He flew up to Olympus, where he carries thunderbolts for Zeus.',
      'On Mount Helicon he struck the ground with his hoof and opened a spring, the Hippocrene, or “horse’s spring”. The hero Bellerophon rode him against the Chimera.',
    ],
    parents: ['poseidon', 'medusa'],
    source: 'Hesiod, Theogony; Pausanias, Description of Greece 9.31',
    picture: 'Rosa Bonheur, Pegasus, 19th century.',
  },
  polyphemus: {
    name: 'Polyphemus',
    relation: 'Son',
    role: 'The Cyclops',
    colour: '#9cc9d4',
    quote: 'My son asked me for one thing. Odysseus paid for it, wave by wave.',
    story: [
      'The one-eyed giant trapped Odysseus and his crew in a cave and began to eat them. They got him drunk, blinded him and escaped under his sheep.',
      'Polyphemus prayed to his father for revenge, and Poseidon kept Odysseus from home for years.',
    ],
    parents: ['poseidon', 'thoosa'],
    source: 'Homer, Odyssey 9',
    picture: 'Arnold Böcklin, Odysseus and Polyphemus, 1896.',
  },
  theseus: {
    name: 'Theseus',
    relation: 'Son',
    role: 'Hero and king of Athens',
    colour: '#f09a78',
    quote: 'Athens calls him its king. I call him my son. Both are true.',
    story: [
      'Theseus killed the Minotaur in the labyrinth on Crete. He was a mortal hero, not a god.',
      'When King Minos doubted who his father was, Theseus dived into the sea. He came back up wearing a cloak and a wreath given to him by Amphitrite.',
    ],
    parents: ['poseidon', 'aethra'],
    source: 'Apollodorus, Library 3.15; Bacchylides, Ode 17',
    picture: 'Laurent de La Hyre, Theseus and Aethra, about 1635.',
  },
  athena: {
    name: 'Athena',
    relation: 'Niece',
    role: 'Goddess of wisdom and strategy',
    colour: '#9db4d8',
    quote: 'My gift was salt water. They preferred her olive tree.',
    story: [
      'Athena was born fully armed from the head of Zeus, after he swallowed her mother Metis.',
      'She and Poseidon both wanted to be patron of the same city. He struck the rock and salt water came out; she planted an olive tree. The city chose her gift and took her name: Athens.',
    ],
    parents: ['zeus'],
    otherParent: 'Metis',
    source: 'Hesiod, Theogony; Apollodorus, Library 3.14',
    picture: 'Olympian Gods: Storm and Myth, project artwork.',
  },
  ares: {
    name: 'Ares',
    relation: 'Nephew',
    role: 'God of war',
    colour: '#ff5a45',
    quote: 'He killed a son of mine, and the gods let him walk free. I have not forgotten.',
    story: [
      'Ares killed Poseidon’s son Halirrhothius for attacking his daughter Alcippe. Poseidon had him tried for murder, and the gods found him not guilty.',
      'The trial was held on a hill in Athens still called the Areopagus, the hill of Ares.',
    ],
    parents: ['zeus', 'hera'],
    source: 'Apollodorus, Library 3.14',
    picture: 'Olympian Gods: Storm and Myth, project artwork.',
  },
  apollo: {
    name: 'Apollo',
    relation: 'Nephew',
    role: 'God of music, prophecy and light',
    colour: '#ffc35c',
    quote: 'We served the king of Troy for a year, he and I. The king never paid us.',
    story: [
      'Zeus once sent Apollo and Poseidon to work for Laomedon, king of Troy, and the city’s great walls were raised. Then Laomedon refused to pay.',
      'Poseidon sent a sea monster against the city, and he later took the Greek side in the Trojan War.',
    ],
    parents: ['zeus'],
    otherParent: 'Leto',
    source: 'Homer, Iliad 7 and 21; Apollodorus, Library 2.5',
    picture: 'Olympian Gods: Storm and Myth, project artwork.',
  },
  artemis: {
    name: 'Artemis',
    relation: 'Niece',
    role: 'Goddess of the hunt and the wild',
    colour: '#b8cdf0',
    quote: 'She hunted beside my son Orion. It did not end well.',
    story: [
      'Artemis is Apollo’s twin. She roams the mountains with her bow and her nymphs.',
      'Orion, a giant hunter and a son of Poseidon, was her companion. In one version Apollo tricked her into shooting him while he was swimming far out at sea. She placed him among the stars.',
    ],
    parents: ['zeus'],
    otherParent: 'Leto',
    source: 'Hesiod, Theogony; Hyginus, Astronomy 2.34',
    picture: 'Olympian Gods: Storm and Myth, project artwork.',
  },
};

export const RELATIVE_IDS = Object.keys(RELATIVES) as RelativeId[];
