/* Toddl service worker — cache-first so the app works fully
   offline after the first visit (planes, waiting rooms…). */

var CACHE = 'toddl-__TODDL_VERSION__';   // stamped per build
var WORDS = ['dog', 'cat', 'bird', 'fish', 'turtle', 'apple', 'banana',
  'strawberry', 'flower', 'tree', 'star', 'moon', 'car', 'boat',
  'teddy-bear', 'ball', 'circle', 'square', 'triangle', 'heart',
  'red', 'blue', 'yellow', 'green', 'one', 'two', 'three', 'four', 'five',
  'spring', 'summer', 'autumn', 'winter',
  'pea', 'lettuce', 'carrot', 'tomato', 'blueberry', 'pumpkin',
  'broccoli', 'cabbage', 'orange',
  // the Christmas theme
  'christmas-tree', 'santa', 'snowman', 'present', 'reindeer', 'bell',
  'snowflake', 'cookie', 'sled', 'mittens', 'candle', 'stocking',
  'penguin', 'elf', 'ornament', 'north-pole', 'happy-birthday',
  'cake', 'cupcake', 'balloon', 'party-hat', 'ice-cream', 'lollipop']
  // the alphabet, by letter name
  .concat('abcdefghijklmnopqrstuvwxyz'.split(''));
var GARDEN = ['watering-can', 'strawberry', 'pea', 'lettuce', 'carrot', 'tomato',
  'blueberry', 'pumpkin', 'apple', 'broccoli', 'cabbage', 'orange'];
var ASSETS = [
  '.',
  'index.html',
  'css/style.css',
  'js/lang.js',
  'lang/es.js',
  'lang/fr.js',
  'lang/de.js',
  'lang/pt.js',
  'lang/it.js',
  'js/audio.js',
  'js/haptics.js',
  'js/wakelock.js',
  'js/theme.js',
  'js/store.js',
  'js/voices.js',
  'js/packs.js',
  'js/recorder.js',
  'js/birthday.js',
  'js/voice-studio.js',
  'js/scenery.js',
  'js/northpole.js',
  'js/bubbles.js',
  'js/shapes.js',
  'js/colors.js',
  'js/garden.js',
  'js/piano.js',
  'js/abc.js',
  'js/blocks.js',
  'js/blocks-world.js',
  'vendor/toddl-3d.js',
  'js/main.js',
  'icons/icon.svg',
  'icons/icon-192.webp',
  'icons/icon-512.webp',
  'manifest.webmanifest',
  'version.json'
].concat(WORDS.map(function (w) { return 'audio/words/' + w + '.mp3'; }))
 .concat(['scene.webp', 'sceneglow.webp', 'orion.webp']
   .map(function (g) { return 'img/galaxy/' + g; }))
 .concat(GARDEN.map(function (g) { return 'img/garden/' + g + '.webp'; }))
 // recorded sound effects for Blocks
 .concat(['wood-light-1', 'wood-light-2', 'wood-light-3', 'wood-light-4', 'wood-light-5',
   'wood-heavy-1', 'wood-heavy-2', 'wood-heavy-3', 'stretch-1',
   'pop-1', 'pop-2'].map(function (n) { return 'audio/sfx/' + n + '.mp3'; }));

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // straight from the network, never the HTTP cache: an update
      // must really be the new build
      return cache.addAll(ASSETS.map(function (u) {
        return new Request(u, { cache: 'reload' });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE) return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var path = new URL(e.request.url).pathname;
  // version.json always comes from the network, so the grown-ups'
  // Update button can see a newer build; cached copy when offline.
  if (/\/version\.json$/.test(path)) {
    e.respondWith(fetch(e.request).catch(function () {
      return caches.match(e.request, { ignoreSearch: true });
    }));
    return;
  }
  // assets carry a ?v= build stamp; the cache keys are the bare paths
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (cached) {
      return cached || fetch(e.request);
    })
  );
});
