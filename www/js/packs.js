/* ============================================================
   Voice packs — Toddl's voice in another language.

   A pack is one file per language (packs/<code>.pack, under 1 MB)
   holding every spoken word as an MP3. Packs are free, are NOT
   inside the app, and are downloaded only when a grown-up picks
   that language (first launch, or Grown-ups > Settings). After
   that the pack lives on the device and Toddl works offline in
   that language.

   Privacy: the download is a plain file request to Toddl's own
   website. Nothing about the child, the grown-up or the device is
   sent with it, and nothing is uploaded.

   File layout (built by tools/packs/build.js):
     4 bytes   length of the header, little-endian
     header    JSON { lang, v, clips: { slug: [offset, length] } }
     body      the MP3s, back to back (offsets count from here)
   ============================================================ */

(function () {
  'use strict';

  // Store apps serve their bundled files from localhost, so they fetch
  // packs from the website. The web version and the sideloaded test
  // app already run from the website and find packs beside the page.
  var STORE_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform &&
    window.Capacitor.isNativePlatform()) && /^localhost$/.test(location.hostname);
  var BASE = STORE_APP ? 'https://jigglebox.github.io/Toddl/packs/' : 'packs/';

  var KEY = 'toddl-packs';          // { code: packVersion } for packs on this device
  var have = {};
  try { have = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* none yet */ }

  function saveHave() {
    try { localStorage.setItem(KEY, JSON.stringify(have)); } catch (e) { /* private mode */ }
  }

  var clips = {};                   // slug -> playable URL, for the current language

  function files() { return ToddlVoices.files(); }
  function path(code) { return 'packs/' + code + '.pack'; }

  function readBuffer(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || new Error('read')); };
      r.readAsArrayBuffer(blob);
    });
  }

  // Reads only the small header; the clips stay as slices of the file.
  function open(blob, code) {
    return readBuffer(blob.slice(0, 4)).then(function (b) {
      if (b.byteLength < 4) throw new Error('short');
      var n = new DataView(b).getUint32(0, true);
      if (!n || n > 200000 || n + 4 > blob.size) throw new Error('header');
      return readBuffer(blob.slice(4, 4 + n)).then(function (h) {
        var text = new TextDecoder('utf-8').decode(new Uint8Array(h));
        var head = JSON.parse(text);
        if (head.lang !== code || !head.clips) throw new Error('wrong pack');
        var body = 4 + n;
        var out = {};
        Object.keys(head.clips).forEach(function (slug) {
          var at = head.clips[slug];
          if (body + at[0] + at[1] > blob.size) throw new Error('cut short');
          out[slug] = blob.slice(body + at[0], body + at[0] + at[1], 'audio/mpeg');
        });
        return { v: head.v, clips: out };
      });
    });
  }

  function use(pack) {
    Object.keys(clips).forEach(function (s) { URL.revokeObjectURL(clips[s]); });
    clips = {};
    Object.keys(pack.clips).forEach(function (s) { clips[s] = URL.createObjectURL(pack.clips[s]); });
  }

  // The file, with onProgress(0..1) where the browser can report it.
  // The language file's packVersion goes up when its voices are recorded again.
  function version(code) { return (ToddlLang.get(code) || {}).packVersion || 1; }

  function fetchPack(code, onProgress) {
    var url = BASE + code + '.pack?v=' + version(code);
    return fetch(url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        var total = parseInt(r.headers.get('content-length'), 10) || 0;
        if (!r.body || !r.body.getReader || !total) return r.blob();
        var reader = r.body.getReader();
        var parts = [];
        var got = 0;
        function pump() {
          return reader.read().then(function (step) {
            if (step.done) return new Blob(parts);
            parts.push(step.value);
            got += step.value.length;
            if (onProgress) onProgress(Math.min(1, got / total));
            return pump();
          });
        }
        return pump();
      });
  }

  // Download a language's voices and keep them on this device.
  // Resolves once the pack is checked and saved; rejects (and keeps
  // nothing) if the download failed or the file is damaged.
  function download(code, onProgress) {
    return fetchPack(code, onProgress).then(function (blob) {
      return open(blob, code).then(function (pack) {
        return files().put(path(code), blob).then(function () {
          have[code] = version(code);
          saveHave();
          if (code === ToddlLang.code()) use(pack);
        });
      });
    });
  }

  function load(code) {
    return files().read(path(code), 'application/octet-stream').then(function (blob) {
      return open(blob, code);
    }).then(use);
  }

  // At launch: open the current language's pack. If its file has gone
  // missing (the system cleared storage), fetch the same pack again;
  // until then audio.js falls back to the device's own speech. If the
  // voices on this device are an older recording, play them now and
  // fetch the new ones quietly for the lines said after that.
  function again() { return download(code).catch(function () { /* offline: try next launch */ }); }
  var ready = Promise.resolve();
  var code = ToddlLang.code();
  if (code !== 'en') {
    ready = load(code).then(function () {
      if (have[code] !== version(code)) again();
    }, again);
  }

  window.ToddlPacks = {
    storeApp: STORE_APP,
    ready: ready,
    has: function (c) { return c === 'en' || !!have[c]; },
    download: download,
    // a language's pack straight from the site, opened but not kept:
    // { v, clips: { slug: Blob } } (the voice line review page)
    fetch: function (c) {
      return fetchPack(c).then(function (blob) { return open(blob, c); });
    },
    // a playable URL for this line in the current language, or null
    url: function (slug) { return clips[slug] || null; }
  };
})();
