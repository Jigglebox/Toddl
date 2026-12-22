/* ============================================================
   Voices — a grown-up's own recordings of Toddl's lines.

   Privacy rule: recordings are files on this device and nothing
   else. They are never uploaded, never sent anywhere, and never
   leave the phone:
     - App Store / Google Play builds write WAV files into the app's
       own private folder (Library without iCloud backup on iOS;
       app files on Android, left out of Google backups by
       res/xml/*backup*.xml).
     - The web version keeps them in this browser's own on-device
       storage (IndexedDB), which no server can read.
   localStorage only holds the list of take ids per line, so the
   game can choose one instantly; the audio is never in there.

   Each line can have several takes; the game picks one at random.
   Takes are kept per language (see key() below).
   A line with no takes falls back to Toddl's built-in voice.
   ============================================================ */

(function () {
  'use strict';

  var KEY = 'toddl-voices';
  var MAX_TAKES = 5;
  var index = {};           // slug -> [take id, ...]
  var urls = {};            // 'slug/id' -> playable URL, once resolved
  var listeners = [];

  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === 'object') index = saved;
  } catch (e) { /* nothing recorded yet */ }

  function saveIndex() {
    try { localStorage.setItem(KEY, JSON.stringify(index)); } catch (e) { /* private mode */ }
  }

  function changed() {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](); } catch (e) { /* keep going */ }
    }
  }

  function fileName(slug, id) { return 'voices/' + slug + '/' + id + '.wav'; }

  /* ---------- where the files live ---------- */

  function nativeFs() {
    var C = window.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null;
    return (C.Plugins && C.Plugins.Filesystem) || null;
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1]); };
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  // Native: real files in the app's private, never-backed-up folder.
  var DIR = 'LIBRARY_NO_CLOUD';
  var nativeStore = {
    put: function (fs, path, blob) {
      return blobToBase64(blob).then(function (b64) {
        return fs.writeFile({ path: path, data: b64, directory: DIR, recursive: true });
      });
    },
    // Read the file back into memory: a file:// link (convertFileSrc)
    // doesn't load when the app runs from a web address, as the test
    // app does. A take is only ~100 KB.
    read: function (fs, path, type) {
      return fs.readFile({ path: path, directory: DIR }).then(function (r) {
        var data = r && r.data;
        if (data && typeof data !== 'string') return data;   // a Blob
        var bin = atob(String(data || ''));
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        if (!bytes.length) throw new Error('empty');
        return new Blob([bytes], { type: type || 'audio/wav' });
      });
    },
    remove: function (fs, path) {
      return fs.deleteFile({ path: path, directory: DIR });
    }
  };

  // Web: this browser's own on-device database.
  var dbPromise = null;
  function db() {
    if (!dbPromise) {
      dbPromise = new Promise(function (resolve, reject) {
        if (!window.indexedDB) { reject(new Error('no-storage')); return; }
        var req = indexedDB.open('toddl-voices', 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('clips'); };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    }
    return dbPromise;
  }

  function idb(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx = d.transaction('clips', mode);
        var req = fn(tx.objectStore('clips'));
        tx.oncomplete = function () { resolve(req && req.result); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  var webStore = {
    put: function (_, path, blob) {
      return idb('readwrite', function (s) { return s.put(blob, path); });
    },
    read: function (_, path) {
      return idb('readonly', function (s) { return s.get(path); }).then(function (blob) {
        if (!blob) throw new Error('missing');
        return blob;
      });
    },
    remove: function (_, path) {
      return idb('readwrite', function (s) { return s['delete'](path); });
    }
  };

  // If the app's file storage ever fails or hangs on this device, switch
  // to the WebView's own on-device database for good. It stays on the
  // phone and out of backups too (res/xml/*backup*.xml).
  var BACKEND_KEY = 'toddl-voices-store';
  var NATIVE_WAIT_MS = 6000;

  function nativeOk() {
    try { return localStorage.getItem(BACKEND_KEY) !== 'web'; } catch (e) { return true; }
  }

  function giveUpNative() {
    try { localStorage.setItem(BACKEND_KEY, 'web'); } catch (e) { /* ok */ }
  }

  function inTime(p) {
    return new Promise(function (resolve, reject) {
      var t = window.setTimeout(function () { reject(new Error('timeout')); }, NATIVE_WAIT_MS);
      p.then(function (v) { window.clearTimeout(t); resolve(v); },
             function (e) { window.clearTimeout(t); reject(e); });
    });
  }

  // put / read / remove a file by path, wherever this device keeps them.
  function store() {
    var fs = nativeOk() ? nativeFs() : null;
    function web(op) {
      return function (path, arg) { return webStore[op](null, path, arg); };
    }
    if (!fs) return { put: web('put'), read: web('read'), remove: web('remove') };
    return {
      put: function (path, blob) {
        return inTime(nativeStore.put(fs, path, blob)).catch(function () {
          giveUpNative();
          return webStore.put(null, path, blob);
        });
      },
      read: function (path, type) {
        return inTime(nativeStore.read(fs, path, type)).catch(function () {
          return webStore.read(null, path);
        });
      },
      remove: function (path) {
        return inTime(nativeStore.remove(fs, path)).catch(function () {
          return webStore.remove(null, path);
        });
      }
    };
  }

  /* ---------- takes ---------- */

  function takes(slug) { return (index[slug] || []).slice(); }

  function resolveUrl(slug, id) {
    var k = slug + '/' + id;
    if (urls[k]) return Promise.resolve(urls[k]);
    return store().read(fileName(slug, id)).then(function (blob) {
      urls[k] = URL.createObjectURL(blob);
      return urls[k];
    });
  }

  // Look every take up once at launch, so the first tap plays the
  // grown-up's voice with no wait. A take whose file has gone missing
  // is quietly dropped from the list.
  function loadAll() {
    var jobs = [];
    Object.keys(index).forEach(function (slug) {
      takes(slug).forEach(function (id) {
        jobs.push(resolveUrl(slug, id).catch(function () { drop(slug, id); }));
      });
    });
    return Promise.all(jobs).then(function () { saveIndex(); changed(); });
  }

  function drop(slug, id) {
    var list = index[slug] || [];
    var at = list.indexOf(id);
    if (at !== -1) list.splice(at, 1);
    if (!list.length) delete index[slug];
    var k = slug + '/' + id;
    if (urls[k] && urls[k].indexOf('blob:') === 0) URL.revokeObjectURL(urls[k]);
    delete urls[k];
  }

  // One of this line's takes at random, ready to play; null if none.
  function pick(slug) {
    var ready = takes(slug).filter(function (id) { return urls[slug + '/' + id]; });
    if (!ready.length) return null;
    return urls[slug + '/' + ready[Math.floor(Math.random() * ready.length)]];
  }

  function add(slug, blob) {
    if (takes(slug).length >= MAX_TAKES) return Promise.reject(new Error('full'));
    var id = Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    return store().put(fileName(slug, id), blob).then(function () {
      index[slug] = takes(slug).concat([id]);
      saveIndex();
      return resolveUrl(slug, id);
    }).then(function () { changed(); return id; });
  }

  function remove(slug, id) {
    return store().remove(fileName(slug, id)).catch(function () { /* already gone */ })
      .then(function () { drop(slug, id); saveIndex(); changed(); });
  }

  function removeAll() {
    var jobs = [];
    Object.keys(index).forEach(function (slug) {
      takes(slug).forEach(function (id) { jobs.push(remove(slug, id)); });
    });
    return Promise.all(jobs);
  }

  // A grown-up records each language separately: "dog" said in English
  // must never answer for "perro". English keeps the plain line name;
  // other languages are filed under their own folder. The birthday
  // message is the grown-up's own words, so it is the same everywhere.
  function key(slug) {
    var lang = window.ToddlLang ? ToddlLang.code() : 'en';
    return (lang === 'en' || slug === 'birthday-message') ? slug : lang + '/' + slug;
  }

  window.ToddlVoices = {
    MAX_TAKES: MAX_TAKES,
    takes: function (slug) { return takes(key(slug)); },
    count: function (slug) { return takes(key(slug)).length; },
    recordedLines: function () { return Object.keys(index).filter(function (s) { return takes(s).length; }); },
    url: function (slug, id) { return resolveUrl(key(slug), id); },
    pick: function (slug) { return pick(key(slug)); },
    add: function (slug, blob) { return add(key(slug), blob); },
    remove: function (slug, id) { return remove(key(slug), id); },
    removeAll: removeAll,
    onChange: function (fn) { listeners.push(fn); },
    // the same on-device file store, for the language voice packs
    files: store,
    ready: loadAll()
  };
})();
