// Reusable field photographs. See docs/photos.md for provenance, rights and selection.
// focus = [centre x, centre y, width, height] in fractions of the source frame.
// It frames the sign group for the viewer. The reader always receives the full JPEG.
export const PHOTOS = Object.freeze({
  "wonderland": {
    "file": "public/signs/wonderland.jpg",
    "sha256": "7f2b121cdb7dae281d5d0f26e422a8a834f211d2cd83688f397b8fb5f45033e3",
    "place": "Mount Rainier, USA",
    "title": "Wonderland Trail Junction (DSC05963.JPG)",
    "alt": "Two brown trail signs at different angles on a single wooden post in a forest.",
    "width": 960,
    "height": 1440,
    "focus": [0.493, 0.35, 0.48, 0.52],
    "author": "NPS Photo",
    "source": "https://npgallery.nps.gov/AssetDetail/cb80ba2c-e675-4fde-aef5-2c8989aab960",
    "license": "National Park Service · public domain",
    "licenseUrl": "https://npgallery.nps.gov/AssetDetail/cb80ba2c-e675-4fde-aef5-2c8989aab960"
  },
  "neuschwanstein": {
    "file": "public/signs/neuschwanstein.jpg",
    "sha256": "70216a8d785d199dcfaa0d6943283b45e1443fa5f93d3a36c2796d2c2c2ed86c",
    "place": "Neuschwanstein, Germany",
    "title": "Signpost for visitors at Neuschwanstein.jpg",
    "alt": "Four white, bilingual, arrow-shaped boards hanging below a lamp in the trees.",
    "width": 960,
    "height": 640,
    "focus": [0.47, 0.56, 0.47, 0.61],
    "author": "Wilfredo Rodríguez (Wilfredor)",
    "source": "https://commons.wikimedia.org/wiki/File:Signpost_for_visitors_at_Neuschwanstein.jpg",
    "license": "CC0 1.0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/"
  },
  "mg-cyclists": {
    "file": "public/signs/mg-cyclists.jpg",
    "sha256": "9661a58f221a262b9bfb273055e91608221eae9945fba0d292971103d2e8c6c5",
    "place": "Mönchengladbach, Germany",
    "title": "Direction signs for cyclists in MG (2026-12) Germany.jpg",
    "alt": "Groups of red and white cycling signs, tilted boards in front of partially hidden signs.",
    "width": 960,
    "height": 841,
    "focus": [0.36, 0.66, 0.655, 0.61],
    "author": "Johann Artur Jans Gutmann (Kaap bij Sneeuw)",
    "source": "https://commons.wikimedia.org/wiki/File:Direction_signs_for_cyclists_in_MG_(2026-12)_Germany.jpg",
    "license": "CC0 1.0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/"
  },
  "cedar-grove": {
    "file": "public/signs/cedar-grove.jpg",
    "sha256": "1ba8fbdc51ce5c00efeec436cb151cc841ab11063bef0d77bfc37740d105abf9",
    "place": "Cedar Grove, USA",
    "title": "Directional sign, Cedar Grove GA.jpg",
    "alt": "A small black panel with five rows of white text beside a road on the left side of the photograph.",
    "width": 960,
    "height": 720,
    "focus": [0.204, 0.251, 0.19, 0.15],
    "author": "John Phelan (Faolin42)",
    "source": "https://commons.wikimedia.org/wiki/File:Directional_sign,_Cedar_Grove_GA.jpg",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/"
  }
});

const item = (id, photo, target, expected, note) =>
  Object.freeze({ id, photo, target, expected: Object.freeze(expected), note });

// The reference is a set. No number, line number or family of distractors goes to the reader.
export const PHOTO_CASES = Object.freeze([
  item('field-01', 'wonderland', 'Longmire', ['left', 'right'], 'Look at the last line of each panel. The upper one gives 2.0 to the right. The lower one gives 3.0 to the left. Both point to Longmire.'),
  item('field-02', 'neuschwanstein', 'Marienbrücke', ['left'], 'The third board points left. Its two neighbours point the other way.'),
  item('field-03', 'mg-cyclists', 'Hauptbahnhof', ['left'], 'Find the rail symbol on the lower board of the left-hand group. The red point sits at its left end.'),
  item('field-04', 'cedar-grove', 'Bouckaert Farms', ['straight'], 'The first arrow points up. Look just to the left of the farm name, above the two left arrows.'),
  item('field-05', 'wonderland', 'Viewpoint', ['left'], 'Viewpoint appears on the lower board, next to the distance 1.2. The arrow sits to its left.'),
  item('field-06', 'neuschwanstein', 'Horse coaches to Hohenschwangau', ['right'], 'The wording appears on the bottom board. Its pointed end faces right. The parking sign shares a place name but labels a different trip.'),
  item('field-07', 'mg-cyclists', 'Rathaus', [], 'No legible board here pairs Rathaus with a direction. The partly hidden signs cannot establish an answer.'),
  item('field-08', 'cedar-grove', 'Campbellton Park', ['right'], 'The fourth row has a right arrow. The row above it is for La Hacienda B&B.'),
  item('field-09', 'wonderland', 'Pyramid Crk. Camp', ['left'], 'The first destination under Wonderland Trail has a left arrow. The trail name is a heading.'),
  item('field-10', 'neuschwanstein', 'Ticket office', [], 'The boards identify a restaurant, parking, a bridge and horse coaches. None labels a ticket office.'),
  item('field-11', 'mg-cyclists', 'Borussia-Park', ['right'], 'The stadium label shares the upper board with Hardt, with a red point at the right end.'),
  item('field-12', 'cedar-grove', 'Cochran Mill Park', ['left'], 'The second row points left. Campbellton Park is lower down and points right.'),
]);
