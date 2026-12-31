/**
 * @module components/WantedPoster
 *
 * Poseidon's wanted poster for Odysseus. It drops from the top of the page into his
 * reply, and his trident pins it there. It stays in the chat after that.
 *
 * The portrait is drawn like a black-figure Greek vase: Odysseus in his sailor's cap,
 * with the olive stake that blinded Polyphemus over his shoulder. The movement is all
 * in the CSS. With reduced motion the poster is simply there.
 */
import './WantedPoster.css';

/** How many waves fit under the portrait, and how wide each one is. */
const WAVES = 10;
const WAVE_WIDTH = 24;

function OdysseusPortrait() {
  return (
    <svg className="wanted-poster__portrait" viewBox="0 0 240 216" aria-hidden="true">
      <rect className="wanted-poster__clay" width="240" height="216" />

      {/* The stake over his shoulder, still glowing at the tip */}
      <path className="wanted-poster__figure" d="M20 48 L31 44 L92 204 L78 204 Z" />
      <path className="wanted-poster__ember" d="M18 49 L11 12 L33 43 Z" />

      <g transform="translate(20 0)">
        {/* Shoulders and cloak */}
        <path
          className="wanted-poster__figure"
          d="M22 200 C26 172 46 160 72 152 L122 150 C150 156 176 168 188 200 Z"
        />
        <path
          className="wanted-poster__cloak"
          d="M22 200 C26 172 46 160 72 152 L88 152 C104 166 108 184 106 200 Z"
        />
        <path
          className="wanted-poster__line"
          d="M40 200 C44 182 54 172 68 164 M58 200 C62 184 70 174 82 166 M78 200 C82 188 88 180 94 176"
        />

        {/* Hair, face and beard */}
        <path
          className="wanted-poster__figure"
          d="M64 66 C58 90 56 112 62 124 C56 130 58 140 66 142 C64 150 70 158 78 156 L126 158
             C138 158 150 160 160 156 C164 144 161 133 154 126 C151 123 149 121 149 118.5
             C149 116.5 147 115.5 144 114.5 C148 113.5 150 111 149 107.5 L147 103.5
             C153 103.5 158 101 156 96.5 L141 70 L138 56 Z"
        />

        {/* His cap, the pilos of a sailor */}
        <path
          className="wanted-poster__figure"
          d="M55 78 C58 48 76 24 98 14 C122 24 138 46 145 68 C140 70 134 70 128 69
             C104 66 80 70 55 78 Z"
        />
        <path
          className="wanted-poster__line"
          d="M58 68 C84 57 114 54 140 60 M64 76.5 C86 70 108 68 128 70.5"
        />

        {/* Lines scratched through the black, as the vase painters did */}
        <path
          className="wanted-poster__line"
          d="M111 89 C117 83 127 83 132 88 M113 95 C118 90 126 90 131 95 C126 99 118 99 113 95 Z"
        />
        <circle className="wanted-poster__eye" cx="122" cy="94.6" r="2.4" />
        <path
          className="wanted-poster__line"
          d="M100 80 C104 98 100 112 108 122 C116 130 128 124 134 112 C139 108 144 108 148 109.5
             M135 117.5 C139 119.5 144 118.5 148 117.5"
        />
        <path
          className="wanted-poster__line"
          d="M108 130 C118 142 138 150 157 151 M116 129 C128 139 142 144 159 144.5
             M126 126 C136 133 146 137 158 137"
        />
        <path
          className="wanted-poster__line"
          d="M89 96 C83 98 83 108 90 110 C95 110 96 104 92 102 M72 82 C67 98 67 112 71 124
             M81 80 C75 92 75 116 79 128 M70 134 C76 138 82 138 88 134 M74 147 C80 150 88 150 94 146"
        />
      </g>

      {/* The sea he is not getting home across */}
      <rect className="wanted-poster__figure" y="196" width="240" height="20" />
      {Array.from({ length: WAVES }, (_, index) => (
        <path
          key={index}
          className="wanted-poster__wave"
          transform={`translate(${index * WAVE_WIDTH} 0)`}
          d="M0 211 C8 211 8 201 15 201 C20 201 21 207.5 16.5 207.5 C14 207.5 14 205 15.5 204.6 M0 211 H24"
        />
      ))}
    </svg>
  );
}

/** Poseidon's trident, stuck in the top of the poster. Its points are behind the paper. */
function TridentPin() {
  return (
    <svg className="wanted-poster__trident" viewBox="0 0 90 120" aria-hidden="true">
      <path
        className="wanted-poster__bronze"
        d="M45 4 V100 M45 58 C22 58 16 66 16 78 V100 M45 58 C68 58 74 66 74 78 V100"
      />
      <path
        className="wanted-poster__shine"
        d="M43 5 V90 M41 56.5 C20 57 14.5 66 14.5 78 V90 M72.5 90 V79 C72.5 68 67 61 52 59.5"
      />
      <path
        className="wanted-poster__barb"
        d="M16 97 L4 89 L13 115 H19 L28 89 Z M45 97 L33 89 L42 115 H48 L57 89 Z M74 97 L62 89 L71 115 H77 L86 89 Z"
      />
      <path className="wanted-poster__collar" d="M37 48 H53 M39 40 H51" />
      <path className="wanted-poster__slit" d="M11 116 H21 M40 116 H50 M69 116 H79" />
    </svg>
  );
}

/** The poster that comes with Poseidon's answer about Odysseus. */
export default function WantedPoster() {
  return (
    <figure className="wanted-poster" aria-label="Wanted poster">
      <div className="wanted-poster__sheet">
        <div className="wanted-poster__paper">
          <p className="wanted-poster__title">Wanted</p>
          <OdysseusPortrait />
          <p className="wanted-poster__name">Odysseus</p>
          <p className="wanted-poster__crime">for blinding my son Polyphemus.</p>
        </div>
      </div>
      <TridentPin />
    </figure>
  );
}
