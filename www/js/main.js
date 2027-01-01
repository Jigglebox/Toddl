/* ============================================================
   Toddl app shell — screen navigation, the grown-ups gate,
   and global guards that keep a toddler safely inside the app
   (no zooming, scrolling, long-press menus, or double-tap).
   ============================================================ */

(function () {
  'use strict';

  var T = ToddlLang.t;

  var GAMES = {
    bubbles: { module: function () { return window.ToddlBubbles; }, stage: 'stage-bubbles' },
    shapes:  { module: function () { return window.ToddlShapes; },  stage: 'stage-shapes' },
    colors:  { module: function () { return window.ToddlColors; },  stage: 'stage-colors' },
    garden:  { module: function () { return window.ToddlGarden; },  stage: 'stage-garden' },
    piano:   { module: function () { return window.ToddlPiano; },   stage: 'stage-piano' },
    abc:     { module: function () { return window.ToddlAbc; },     stage: 'stage-abc' },
    blocks:  { module: function () { return window.ToddlBlocks; },  stage: 'stage-blocks' }
  };

  // The order games flow through when the child just keeps playing.
  var GAME_ORDER = ['bubbles', 'shapes', 'colors', 'garden', 'piano', 'abc', 'blocks'];

  // Parents can drop games from the rotation (grown-ups panel).
  var rotation = { bubbles: true, shapes: true, colors: true, garden: true,
    piano: true, abc: true, blocks: true };
  try {
    var savedRotation = JSON.parse(localStorage.getItem('toddl-rotation'));
    if (savedRotation) {
      GAME_ORDER.forEach(function (g) {
        if (typeof savedRotation[g] === 'boolean') rotation[g] = savedRotation[g];
      });
    }
  } catch (e) { /* defaults are fine */ }

  function saveRotation() {
    try {
      localStorage.setItem('toddl-rotation', JSON.stringify(rotation));
    } catch (e) { /* private mode */ }
  }

  // Two ways to play. Pick ONE game and it stays: a finished round
  // lingers a moment and then the game quietly resets itself, and a
  // long visit resets it too. Or Shuffle Play, which wanders between
  // whichever games the grown-ups left switched on, never repeating
  // the one just played.
  var mode = 'single';
  var VISIT_MS = 70000;          // shuffle: no visit outstays its welcome
  var STAY_RESET_MS = 120000;    // single game: a fresh round after this long
  var ROUND_LINGER_MS = 10000;   // single game: enjoy the finished round first
  var restartTimer = null;

  var activeGame = null;
  var btnHome = document.getElementById('btn-home');
  var leaveTimer = null;
  var visitTimer = null;

  /* ---------- Screen switching ---------- */

  function showScreen(id, crossfade) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) {
      var s = screens[i];
      if (s.id === id) {
        s.classList.remove('is-leaving');
        s.classList.add('is-active');
      } else if (crossfade && s.classList.contains('is-active')) {
        // Keep the old screen visible while it fades under the new one.
        s.classList.remove('is-active');
        s.classList.add('is-leaving');
      } else {
        s.classList.remove('is-active', 'is-leaving');
      }
    }
    if (leaveTimer) window.clearTimeout(leaveTimer);
    leaveTimer = window.setTimeout(function () {
      var leaving = document.querySelectorAll('.screen.is-leaving');
      for (var j = 0; j < leaving.length; j++) {
        leaving[j].classList.remove('is-leaving');
      }
    }, 750);
  }

  function armVisitTimer() {
    if (visitTimer) window.clearTimeout(visitTimer);
    visitTimer = window.setTimeout(function () {
      visitTimer = null;
      if (!activeGame) return;
      if (mode === 'shuffle') window.ToddlFlow.next();
      else restartGame();
    }, mode === 'shuffle' ? VISIT_MS : STAY_RESET_MS);
  }

  // The same game, fresh: the stage dips out for a beat and comes
  // back with a new round.
  function restartGame() {
    if (!activeGame) return;
    var name = activeGame;
    var stageEl = document.getElementById(GAMES[name].stage);
    stageEl.classList.add('is-resetting');
    window.setTimeout(function () {
      stageEl.classList.remove('is-resetting');
      if (activeGame !== name) return;
      openGame(name, false);
    }, 420);
  }

  function enabledGames() {
    var on = GAME_ORDER.filter(function (g) { return rotation[g]; });
    return on.length ? on : GAME_ORDER.slice();
  }

  function pickShuffle(exclude) {
    var pool = enabledGames().filter(function (g) { return g !== exclude; });
    if (!pool.length) pool = enabledGames();
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function clearVisitTimer() {
    if (visitTimer) { window.clearTimeout(visitTimer); visitTimer = null; }
  }

  function openGame(name, crossfade) {
    var game = GAMES[name];
    if (!game) return;
    closeGame();
    showScreen('screen-' + name, crossfade);
    btnHome.hidden = false;
    game.module().start(document.getElementById(game.stage));
    activeGame = name;
    lastW = window.innerWidth; lastH = window.innerHeight;   // the size it was laid out for
    armVisitTimer();
  }

  /* ---------- Seamless flow ----------
     When a game reaches a natural resting point (enough bubbles
     popped, a couple of puzzles done, the garden fully bloomed),
     it calls ToddlFlow.next() and the next activity gently
     crossfades in. The child never has to find a menu — play
     simply continues. */

  window.ToddlFlow = {
    // lingerMs: optional override for how long a finished round stays
    // up in single-game mode before resetting (default ROUND_LINGER_MS).
    next: function (lingerMs) {
      if (!activeGame) return;
      if (mode === 'single') {
        // Stay on this game: let the finished round be enjoyed, then reset.
        if (restartTimer) return;
        restartTimer = window.setTimeout(function () {
          restartTimer = null;
          restartGame();
        }, lingerMs != null ? lingerMs : ROUND_LINGER_MS);
        return;
      }
      openGame(pickShuffle(activeGame), true);
    },
    mode: function () { return mode; },
    // A game can ask for more time when something special is happening
    // (e.g. the galaxy sky) so the moment isn't cut short.
    extend: function () {
      if (activeGame) armVisitTimer();
    }
  };

  function closeGame() {
    if (!activeGame) return;
    clearVisitTimer();
    if (restartTimer) { window.clearTimeout(restartTimer); restartTimer = null; }
    GAMES[activeGame].module().stop();
    activeGame = null;
  }

  function goHome() {
    closeGame();
    btnHome.hidden = true;
    showScreen('screen-home');
  }

  var cards = document.querySelectorAll('.game-card');
  for (var i = 0; i < cards.length; i++) {
    (function (card) {
      onTap(card, function () {
        ToddlAudio.unlock();
        ToddlAudio.tap();
        mode = 'single';
        openGame(card.getAttribute('data-game'));
      });
    })(cards[i]);
  }

  var btnShuffle = document.getElementById('btn-shuffle');
  if (btnShuffle) {
    onTap(btnShuffle, function () {
      ToddlAudio.unlock();
      ToddlAudio.chime();
      mode = 'shuffle';
      openGame(pickShuffle(null));
    });
  }

  // Buttons must not depend on synthesized clicks: with the global
  // touch-gesture swallow, iOS drops the click when a tapping finger
  // wobbles a few pixels — which silently killed the home button.
  // pointerup always fires; click stays as a desktop fallback behind
  // a duplicate guard.
  function onTap(el, fn) {
    var last = 0;
    function fire(e) {
      var now = Date.now();
      if (now - last < 500) return;
      last = now;
      fn(e);
    }
    el.addEventListener('pointerup', function (e) {
      if (e.isPrimary) fire(e);
    });
    el.addEventListener('click', fire);
  }

  onTap(btnHome, goHome);

  /* ---------- Grown-ups gate (press and hold 2 seconds) ----------
     A toddler taps; only a grown-up will read "hold" and keep a
     finger down. Simple, no reading of numbers required. */

  var parentsBtn = document.getElementById('btn-parents');
  var holdTimer = null;

  function startHold(e) {
    e.preventDefault();
    parentsBtn.classList.add('is-holding');
    holdTimer = window.setTimeout(function () {
      parentsBtn.classList.remove('is-holding');
      openParents();
    }, 2000);
  }

  function cancelHold() {
    parentsBtn.classList.remove('is-holding');
    if (holdTimer) { window.clearTimeout(holdTimer); holdTimer = null; }
  }

  parentsBtn.addEventListener('pointerdown', startHold);
  parentsBtn.addEventListener('pointerup', cancelHold);
  parentsBtn.addEventListener('pointercancel', cancelHold);
  parentsBtn.addEventListener('pointerleave', cancelHold);

  function openParents() {
    syncToggle('toggle-sound', ToddlAudio.getSetting('sound'));
    syncToggle('toggle-voice', ToddlAudio.getSetting('voice'));
    syncToggle('toggle-music', ToddlAudio.getSetting('music'));
    syncToggle('toggle-keep-awake', ToddlWakeLock.isEnabled());
    GAME_ORDER.forEach(function (g) {
      syncToggle('toggle-game-' + g, rotation[g]);
    });
    syncThemePanel();
    syncTester();
    refreshStore();
    showScreen('screen-parents');
    checkForUpdate();
  }

  function syncToggle(id, value) {
    document.getElementById(id).setAttribute('aria-checked', value ? 'true' : 'false');
  }

  // Flip a switch's state and hand the new value to onChange.
  function wireSwitch(id, onChange) {
    var el = document.getElementById(id);
    el.addEventListener('click', function () {
      var next = el.getAttribute('aria-checked') !== 'true';
      el.setAttribute('aria-checked', next ? 'true' : 'false');
      onChange(next);
    });
  }

  ['sound', 'voice', 'music'].forEach(function (key) {
    wireSwitch('toggle-' + key, function (next) {
      ToddlAudio.setSetting(key, next);
      if (next && key === 'sound') ToddlAudio.tap();
    });
  });

  wireSwitch('toggle-keep-awake', ToddlWakeLock.setEnabled);

  GAME_ORDER.forEach(function (g) {
    wireSwitch('toggle-game-' + g, function (next) {
      rotation[g] = next;
      saveRotation();
    });
  });

  onTap(document.getElementById('btn-parents-done'), goHome);

  // One section at a time; the tabs down the side switch between them.
  var parentTabs = document.querySelectorAll('.parents-tab');
  var parentsBody = document.querySelector('.parents-body');

  function showParentsTab(name) {
    for (var i = 0; i < parentTabs.length; i++) {
      var tab = parentTabs[i];
      var on = tab.getAttribute('data-tab') === name;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !on;
    }
    parentsBody.scrollTop = 0;
  }

  for (var ti = 0; ti < parentTabs.length; ti++) {
    (function (tab) {
      onTap(tab, function () { showParentsTab(tab.getAttribute('data-tab')); });
    })(parentTabs[ti]);
  }

  /* ---------- Themes and Support Toddl ----------
     Themes holds only switches: the free Christmas theme, and each
     add-on once it's owned (the Birthday theme also has the child's
     name and the birthday message). Support Toddl holds the add-ons
     for sale, each a .theme-pack card with its own Buy, and one
     Restore purchases for them all. */

  var packStatus = document.getElementById('pack-status');
  var btnRestore = document.getElementById('btn-restore');
  var packCards = document.querySelectorAll('.theme-pack[data-pack]');
  var birthdayName = document.getElementById('birthday-name');
  var buying = false;

  var NO_STORE = 'Add-ons can be bought in the Toddl app from the App Store or Google Play.';
  var PACK_THANKS = {
    green: 'Thank you! Green hats have joined the red ones.',
    birthday: 'Thank you! Turn on the Birthday theme in Themes, add a name, and record your message.',
    voice: 'Thank you! Open Your voice to start recording.'
  };

  // A pack's card can also sit on its own tab (Your voice), so purchase
  // news shows beside the card that was tapped.
  function packSay(text, card) {
    var near = card && card.parentNode.querySelector('.pack-status');
    packStatus.textContent = '';
    document.getElementById('voice-pack-status').textContent = '';
    (near || packStatus).textContent = text || '';
  }

  function eachPack(fn) {
    for (var i = 0; i < packCards.length; i++) fn(packCards[i], packCards[i].getAttribute('data-pack'));
  }

  function birthdayMessageStatus() {
    var n = ToddlVoices.count('birthday-message');
    document.getElementById('birthday-message-status').textContent = n
      ? (n === 1 ? T('Recorded.') : T('{n} takes recorded. Toddl picks one at random.', { n: n }))
      : T('Not recorded yet. Until then Toddl says \u201cHappy birthday\u201d.');
    document.getElementById('btn-birthday-record').textContent = n ? T('Change') : T('Record');
  }

  function syncThemePanel() {
    var t = ToddlTheme.get();
    syncToggle('toggle-theme-christmas', t.christmas);
    syncToggle('toggle-green-hats', t.greenOn);
    syncToggle('toggle-birthday', t.birthdayOn);
    document.getElementById('row-green-hats').hidden = !ToddlTheme.owns('green');
    document.getElementById('birthday-settings').hidden = !ToddlTheme.owns('birthday');
    document.getElementById('voice-tools').hidden = !ToddlTheme.owns('voice');
    document.getElementById('voice-locked').hidden = ToddlTheme.owns('voice');
    if (document.activeElement !== birthdayName) birthdayName.value = t.childName;
    document.getElementById('birthday-name-preview').textContent = t.childName || T('name');
    birthdayMessageStatus();

    var allOwned = true;
    eachPack(function (card, pack) {
      var owned = ToddlTheme.owns(pack);
      if (!owned) allOwned = false;
      card.querySelector('.pack-buy').hidden = owned;
      card.querySelector('.pack-price').hidden = owned;
      card.classList.toggle('is-owned', owned);
      var art = card.querySelector('.pack-art');
      if (!art.firstChild) {
        if (pack === 'green') {
          art.appendChild(ToddlTheme.hat('red'));
          art.appendChild(ToddlTheme.hat('green'));
        } else if (pack === 'birthday') {
          art.innerHTML = ToddlBirthday.balloon('#e6b8b0', '#cf9188') +
            ToddlBirthday.balloon('#ecd9a0', '#d4b96a') + ToddlBirthday.balloon('#a8bfd4', '#7f9db8');
        } else if (pack === 'voice') {
          art.innerHTML = '<svg viewBox="0 0 60 60"><rect x="21" y="6" width="18" height="30" rx="9" fill="#e6b8b0"/>' +
            '<path d="M13 28 a17 17 0 0 0 34 0" fill="none" stroke="#a08fb8" stroke-width="4" stroke-linecap="round"/>' +
            '<path d="M30 45 V54 M21 54 H39" stroke="#a08fb8" stroke-width="4" stroke-linecap="round"/></svg>';
        }
      }
    });
    btnRestore.hidden = allOwned || !ToddlStore.available();
  }

  // The store's own prices, and what's already bought on this account.
  function refreshStore() {
    if (!ToddlStore.available()) {
      packSay(T(NO_STORE));
      return;
    }
    packSay('');
    eachPack(function (card, pack) {
      if (ToddlTheme.owns(pack)) return;
      ToddlStore.price(pack).then(function (p) {
        if (p) card.querySelector('.pack-price').textContent = p;
      });
    });
  }

  // Ownership only ever gets added here, never taken away.
  function grant(mine) {
    var any = false;
    Object.keys(mine || {}).forEach(function (pack) {
      if (mine[pack] && !ToddlTheme.owns(pack)) { ToddlTheme.setOwned(pack, true); any = true; }
    });
    if (any) syncThemePanel();
    return any;
  }

  // Turning one theme on turns the other off, so redraw both switches.
  wireSwitch('toggle-theme-christmas', function (on) { ToddlTheme.setChristmas(on); syncThemePanel(); });
  wireSwitch('toggle-green-hats', ToddlTheme.setGreenOn);
  wireSwitch('toggle-birthday', function (on) { ToddlTheme.setBirthdayOn(on); syncThemePanel(); });

  var nameTimer = null;
  birthdayName.addEventListener('input', function () {
    document.getElementById('birthday-name-preview').textContent = birthdayName.value.trim() || T('name');
    if (nameTimer) window.clearTimeout(nameTimer);
    nameTimer = window.setTimeout(function () { ToddlTheme.setChildName(birthdayName.value); }, 400);
  });
  birthdayName.addEventListener('change', function () { ToddlTheme.setChildName(birthdayName.value); });
  birthdayName.addEventListener('keydown', function (e) { if (e.key === 'Enter') birthdayName.blur(); });

  onTap(document.getElementById('btn-birthday-record'), function () {
    ToddlStudio.open('birthday-message');
  });
  ToddlVoices.onChange(birthdayMessageStatus);

  eachPack(function (card, pack) {
    onTap(card.querySelector('.pack-buy'), function () {
      if (buying) return;
      if (!ToddlStore.available()) { packSay(T(NO_STORE), card); return; }
      buying = true;
      packSay(T('Opening the store…'), card);
      ToddlStore.buy(pack).then(function (ok) {
        buying = false;
        if (ok) {
          ToddlTheme.setOwned(pack, true);
          syncThemePanel();
          packSay(T(PACK_THANKS[pack]), card);
        } else {
          packSay(T('The purchase is not complete yet. Nothing has been unlocked.'), card);
        }
      }).catch(function () {
        buying = false;
        packSay(T('The purchase did not go through, and nothing was charged.'), card);
      });
    });
  });

  onTap(btnRestore, function () {
    if (buying) return;
    buying = true;
    packSay(T('Looking for your purchases…'));
    ToddlStore.restore().then(function (mine) {
      buying = false;
      packSay(grant(mine) ? T('Welcome back! Your add-ons are restored.')
        : T('No earlier purchase was found on this account.'));
    }).catch(function () {
      buying = false;
      packSay(T('The store could not be reached. Please try again later.'));
    });
  });

  // Packs bought on this account before (new phone, reinstall) come
  // back by themselves.
  if (ToddlStore.available()) {
    ToddlStore.owned().then(grant).catch(function () { /* no store reachable */ });
  }

  /* ---------- Language ----------
     English is built in. Any other language is free: picking it
     downloads that language's voices once (packs.js), and from then
     on Toddl speaks and shows its words in it, offline too. Nothing is
     downloaded until a grown-up picks a language, here or on the
     first-launch card. The page reloads to apply a new language. */

  var REOPEN_KEY = 'toddl-reopen';
  var langBusy = false;

  function packSize(lang) {
    return (lang.packMb || 1).toLocaleString(lang.locale || lang.code, { maximumFractionDigits: 1 }) + ' MB';
  }

  // statusEl hears about progress in the language being picked, so a
  // grown-up who doesn't read English can follow it.
  function chooseLanguage(code, statusEl, reopenTab) {
    if (langBusy) return;
    var tl = function (text, vars) { return ToddlLang.tIn(code, text, vars); };
    function apply() {
      ToddlLang.set(code);
      try {
        if (reopenTab) sessionStorage.setItem(REOPEN_KEY, reopenTab);
      } catch (e) { /* just lands on the home screen */ }
      window.location.reload();
    }
    if (ToddlPacks.has(code)) { apply(); return; }
    langBusy = true;
    document.body.classList.add('is-lang-busy');
    statusEl.textContent = tl('Downloading the voices\u2026');
    ToddlPacks.download(code, function (p) {
      statusEl.textContent = tl('Downloading the voices\u2026 {p}%', { p: Math.round(p * 100) });
    }).then(apply, function () {
      langBusy = false;
      document.body.classList.remove('is-lang-busy');
      statusEl.textContent = tl('The download did not finish. Check the internet connection and try again.');
    });
  }

  function langHint(lang, own) {
    var tl = function (text, vars) { return own ? ToddlLang.tIn(lang.code, text, vars) : T(text, vars); };
    if (lang.code === 'en') return tl('Built in');
    return ToddlPacks.has(lang.code) ? tl('Voices are on this device')
      : tl('Free download \u00b7 {size}', { size: packSize(lang) });
  }

  (function buildLanguageRows() {
    var list = document.getElementById('lang-list');
    var status = document.getElementById('lang-status');
    ToddlLang.list().forEach(function (lang) {
      var current = lang.code === ToddlLang.code();
      var row = document.createElement('div');
      row.className = 'setting-row';
      row.innerHTML = '<span class="setting-name">' + lang.name +
        ' <span class="setting-hint">' + langHint(lang, false) + '</span></span>' +
        (current ? '<span class="lang-current">\u2713 ' + T('In use') + '</span>'
          : '<button class="parents-update pack-buy" data-lang="' + lang.code + '">' +
            (ToddlPacks.has(lang.code) ? T('Use') : T('Download')) + '</button>');
      list.appendChild(row);
      var btn = row.querySelector('button');
      if (btn) onTap(btn, function () { chooseLanguage(lang.code, status, 'sound'); });
    });
  })();

  // First launch: ask before anything else. The card speaks the
  // device's own language when Toddl has it.
  (function firstLaunch() {
    if (ToddlLang.chosen()) return;
    var pick = document.getElementById('lang-pick');
    var device = ToddlLang.deviceCode();
    document.getElementById('lang-pick-title').textContent = ToddlLang.tIn(device, 'Choose your language');
    document.getElementById('lang-pick-note').textContent =
      ToddlLang.tIn(device, 'For grown-ups. You can change it later in the grown-ups menu, under Settings.');
    var status = document.getElementById('lang-pick-status');
    var listEl = document.getElementById('lang-pick-list');
    ToddlLang.list().forEach(function (lang) {
      var b = document.createElement('button');
      b.className = 'lang-choice' + (lang.code === device ? ' is-suggested' : '');
      b.setAttribute('data-lang', lang.code);
      b.innerHTML = lang.name + '<span class="setting-hint">' + langHint(lang, true) + '</span>';
      listEl.appendChild(b);
      onTap(b, function () {
        if (lang.code === ToddlLang.code()) {      // English: nothing to fetch or reload
          ToddlLang.set(lang.code);
          pick.hidden = true;
          showWelcome();
          return;
        }
        chooseLanguage(lang.code, status, null);
      });
    });
    pick.hidden = false;
  })();

  /* ---------- Welcome ----------
     Once, after the language is settled: one card that tells the
     grown-up how Toddl works. Start playing is the skip, and it never
     comes back. The child gets no tutorial; the games explain
     themselves. */

  var WELCOME_KEY = 'toddl-welcomed';

  function showWelcome() {
    var card = document.getElementById('welcome');
    try {
      if (localStorage.getItem(WELCOME_KEY)) return;
    } catch (e) { return; }            // can't remember it, so don't nag every launch
    card.hidden = false;
    onTap(document.getElementById('btn-welcome-done'), function () {
      card.hidden = true;
      try { localStorage.setItem(WELCOME_KEY, '1'); } catch (e) { /* private mode */ }
    });
  }

  if (ToddlLang.chosen()) showWelcome();

  /* ---------- Suggestions ----------
     Behind the grown-ups gate like everything else here. Sending hands
     the note to the device's email app via mailto:, so Toddl itself
     collects and transmits nothing (it stays a Kids-category app with
     no data collection). Capacitor opens mailto: in the mail app on
     both iOS and Android. */

  var IDEAS_TO = 'instinctengineer@gmail.com';
  var ideasText = document.getElementById('ideas-text');
  var btnIdeas = document.getElementById('btn-ideas-send');
  var ideasStatus = document.getElementById('ideas-status');

  function syncIdeasButton() {
    btnIdeas.disabled = !ideasText.value.trim();
  }

  ideasText.addEventListener('input', function () {
    syncIdeasButton();
    ideasStatus.textContent = '';
  });

  onTap(btnIdeas, function () {
    var note = ideasText.value.trim();
    if (!note) return;
    var body = note + '\n\n--\nToddl version ' + VERSION + ' (' + ToddlLang.code() + ')';
    window.location.href = 'mailto:' + IDEAS_TO +
      '?subject=' + encodeURIComponent('Toddl suggestion') +
      '&body=' + encodeURIComponent(body);
    ideasStatus.textContent = T('Opening your email app. If nothing opens, email {to} directly. Thank you!', { to: IDEAS_TO });
  });

  /* ---------- Rate and Share ----------
     Behind the grown-ups gate, like every other way out of the app.
     Each store app points at its own store page; the website shares
     its own address and has nothing to rate. Nothing is prompted:
     a grown-up has to come here and tap. */

  var PLATFORM = (function () {
    var C = window.Capacitor;
    return (C && C.getPlatform && C.getPlatform()) || 'web';
  })();

  // A Capacitor plugin, or null in a browser.
  function nativePlugin(name) {
    var C = window.Capacitor;
    return (PLATFORM !== 'web' && C.Plugins && C.Plugins[name]) || null;
  }

  var STORE_PAGE = {
    android: 'https://play.google.com/store/apps/details?id=com.jigglebox.toddl',
    ios: 'https://apps.apple.com/app/id6849971460'
  }[PLATFORM];
  var shareStatus = document.getElementById('share-status');

  document.getElementById('row-rate').hidden = !STORE_PAGE;

  onTap(document.getElementById('btn-rate'), function () {
    // Capacitor hands a link to another site to the system, which
    // opens it in the store app.
    window.location.href = STORE_PAGE + (PLATFORM === 'ios' ? '?action=write-review' : '');
  });

  onTap(document.getElementById('btn-share'), function () {
    var what = {
      title: 'Toddl',
      text: T('Toddl: calm games for toddlers, with no ads.'),
      url: STORE_PAGE || window.location.href.split(/[?#]/)[0],
      dialogTitle: T('Share Toddl')
    };
    var plugin = nativePlugin('Share');
    var sharer = plugin || (navigator.share ? navigator : null);
    shareStatus.textContent = '';
    if (sharer) {
      // closing the share sheet without sending rejects; that's fine
      sharer.share(what).catch(function () { /* nothing was shared */ });
      return;
    }
    var copied = navigator.clipboard && navigator.clipboard.writeText
      ? navigator.clipboard.writeText(what.text + ' ' + what.url) : Promise.reject();
    copied.then(function () {
      shareStatus.textContent = T('Link copied. Paste it into a message.');
    }, function () {
      shareStatus.textContent = what.url;
    });
  });

  /* ---------- Android Back ----------
     Back steps out one layer at a time: the recorder, then a game or
     the grown-ups menu, and only on the home screen does it offer to
     leave, behind a question, so one stray swipe never closes Toddl.
     The question goes away by itself if nobody answers. */

  var exitAsk = document.getElementById('exit-ask');
  var exitTimer = null;

  function showExitAsk(on) {
    if (exitTimer) { window.clearTimeout(exitTimer); exitTimer = null; }
    exitAsk.hidden = !on;
    if (on) exitTimer = window.setTimeout(function () { showExitAsk(false); }, 8000);
  }

  function onBack() {
    var studio = document.querySelector('.studio');
    if (!exitAsk.hidden) showExitAsk(false);
    else if (studio && !studio.hidden) ToddlStudio.close();
    else if (!document.getElementById('screen-home').classList.contains('is-active')) goHome();
    else showExitAsk(true);
  }

  onTap(document.getElementById('btn-exit-stay'), function () { showExitAsk(false); });
  onTap(document.getElementById('btn-exit-leave'), function () {
    showExitAsk(false);
    var app = nativePlugin('App');
    if (app) app.exitApp();
  });

  (function () {
    var app = PLATFORM === 'android' && nativePlugin('App');
    if (app) app.addListener('backButton', onBack);
  })();

  /* ---------- Grown-ups menu scrolling ----------
     The whole app suppresses native touch gestures, so a long section
     scrolls through its own pointer-drag code — deterministic on
     every device. Taps still click; real drags scroll and swallow
     the accidental click that would fire on release. */

  (function () {
    var panel = parentsBody;
    if (!panel) return;
    var tracking = false;
    var lastY = 0;
    var moved = 0;

    panel.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary) return;
      tracking = true;
      lastY = e.clientY;
      moved = 0;
    });

    panel.addEventListener('pointermove', function (e) {
      if (!tracking || !e.isPrimary) return;
      var dy = e.clientY - lastY;
      lastY = e.clientY;
      moved += Math.abs(dy);
      panel.scrollTop -= dy;
      // Once this is clearly a drag, capture the pointer so one long
      // swipe keeps scrolling beyond the panel's edge. Capturing only
      // after movement means plain taps still click buttons normally
      // (capture would steal pointerup from them).
      if (moved > 8 && !panel.hasPointerCapture(e.pointerId)) {
        try { panel.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      }
    });

    var dragEndAt = 0;
    function endScroll() {
      if (tracking && moved > 12) dragEndAt = Date.now();
      tracking = false;
    }
    panel.addEventListener('pointerup', endScroll);
    panel.addEventListener('pointercancel', endScroll);

    // A drag that scrolled shouldn't also flip whatever toggle the
    // finger happened to lift from — swallow only the click that
    // immediately follows the drag, never a later deliberate tap.
    panel.addEventListener('click', function (e) {
      if (Date.now() - dragEndAt < 400) {
        e.stopPropagation();
        e.preventDefault();
      }
      moved = 0;
    }, true);

    // Desktop nicety: the wheel scrolls too.
    panel.addEventListener('wheel', function (e) {
      panel.scrollTop += e.deltaY;
      e.preventDefault();
    }, { passive: false });
  })();

  /* ---------- Toddler-proofing ---------- */

  // Block long-press context menus, double-tap zoom, and pinch zoom.
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); });

  // Toddlers rest extra fingers and palms on the glass. Swallow every
  // raw touch gesture at the document level (passive: false) so a
  // second finger can never scroll, rubber-band, or feed Safari a
  // navigation gesture — pointer events for the games still fire.
  // The one legitimate scroller is the grown-ups panel: touches that
  // start inside it keep their native scroll.
  document.addEventListener('touchmove', function (e) {
    var t = e.target;
    if (t && t.closest && t.closest('.parents-panel')) return;
    e.preventDefault();
  }, { passive: false });

  /* ---------- Device motion service ----------
     One app-wide gyroscope reader. iOS only grants motion access when
     requested during a clean user gesture, so we ask on the very first
     tap (and again on later taps until granted). The galaxy reads the
     accumulated view direction from here every frame. */

  window.ToddlMotion = (function () {
    var accAz = 0;          // continuous azimuth, radians (multi-turn safe)
    var elev = 0;           // elevation relative to how the phone is held
    var lastAz = null;
    var baseEl = null;
    var active = false;     // true once real sensor events arrive
    var attached = false;
    var granted = false;

    function wrapPi(a) {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    }

    // W3C deviceorientation angles (Z-X'-Y'' intrinsic) → the direction
    // the user is looking (out of the back of the screen).
    function viewDirection(alpha, beta, gamma) {
      var d = Math.PI / 180;
      var cX = Math.cos(beta * d), sX = Math.sin(beta * d);
      var cY = Math.cos(gamma * d), sY = Math.sin(gamma * d);
      var cZ = Math.cos(alpha * d), sZ = Math.sin(alpha * d);
      var zx = cY * sZ * sX + cZ * sY;
      var zy = sZ * sY - cZ * cY * sX;
      var zz = cX * cY;
      return {
        az: Math.atan2(-zx, -zy),
        el: Math.asin(Math.max(-1, Math.min(1, -zz)))
      };
    }

    function handle(e) {
      if (e.beta == null || e.gamma == null) return;
      var v = viewDirection(e.alpha || 0, e.beta, e.gamma);
      if (lastAz === null) {
        lastAz = v.az;
        baseEl = v.el;
        return;
      }
      accAz += wrapPi(v.az - lastAz);
      lastAz = v.az;
      elev = v.el - baseEl;
      active = true;
    }

    function attach() {
      if (attached) return;
      attached = true;
      window.addEventListener('deviceorientation', handle);
    }

    function request() {
      if (granted) return;
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' &&
            typeof DeviceOrientationEvent.requestPermission === 'function') {
          DeviceOrientationEvent.requestPermission().then(function (state) {
            if (state === 'granted') { granted = true; attach(); }
          }).catch(function () { /* keep drag fallback */ });
        } else {
          granted = true;
          attach();
        }
      } catch (e) { /* keep drag fallback */ }
    }

    return {
      request: request,
      get: function () {
        return { azimuth: accAz, elevation: elev, active: active };
      }
    };
  })();

  // Toddl says hello with the round-finished chime.
  ToddlAudio.hello();

  // First interaction anywhere unlocks audio (mobile autoplay policy)
  // and is the cleanest possible gesture to request motion access.
  document.addEventListener('pointerdown', function unlockOnce() {
    ToddlAudio.unlock();
    window.ToddlMotion.request();
    document.removeEventListener('pointerdown', unlockOnce);
  });

  // Keep game layouts sane if the device rotates mid-game. Only a real
  // change of shape restarts the game: system bars sliding in and out
  // (a toddler's palm at the screen edge) also fire resize, and
  // restarting on those wiped the round, so Bubbles never reached its
  // end and Shuffle Play never moved on.
  var resizeTimer = null;
  var lastW = 0, lastH = 0;   // set by openGame
  window.addEventListener('resize', function () {
    if (!activeGame) return;
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      var w = window.innerWidth, h = window.innerHeight;
      var turned = (w > h) !== (lastW > lastH);
      var resized = Math.abs(w - lastW) > lastW * 0.15 || Math.abs(h - lastH) > lastH * 0.15;
      if (!turned && !resized) return;
      lastW = w; lastH = h;
      if (!activeGame) return;
      var game = GAMES[activeGame];
      game.module().stop();
      game.module().start(document.getElementById(game.stage));
    }, 300);
  });

  /* ---------- Updates ----------
     Every build is stamped with its git sha (resources/stamp-version.sh,
     run by CI). The grown-ups panel compares the running stamp with the
     server's version.json; Update throws away the offline copy and
     reloads straight from the network. The store apps bundle their
     files, so they update through the App Store / Google Play instead:
     there the row just shows the version and the button is hidden. */

  // Store apps serve their bundled files from localhost; the sideloaded
  // test APK loads the live site and keeps the Update button.
  var IS_NATIVE = ToddlPacks.storeApp;

  var VERSION = (function () {
    var m = document.querySelector('meta[name="toddl-version"]');
    var v = m ? m.getAttribute('content') : '';
    return (!v || v.indexOf('__') === 0) ? 'dev' : v;
  })();
  var updateStatus = document.getElementById('update-status');
  var btnUpdate = document.getElementById('btn-update');

  /* ---------- Tester tools ----------
     The sideloaded test APK and the web build can switch any add-on
     on or off without a purchase. Store builds (served from localhost)
     never show this. */

  var PACK_NAMES = { green: 'Green Santa hats', birthday: 'Birthday theme', voice: 'Your voice' };
  if (!IS_NATIVE) {
    var testerList = document.getElementById('tester-packs');
    Object.keys(ToddlStore.PACKS).forEach(function (pack) {
      var row = document.createElement('div');
      row.className = 'setting-row';
      row.innerHTML = '<span class="setting-name">' + T(PACK_NAMES[pack] || pack) +
        ' <span class="setting-hint">' + T('Unlocked without buying') + '</span></span>' +
        '<button class="toggle" id="toggle-own-' + pack + '" role="switch" aria-checked="false" aria-label="Unlock ' +
        (PACK_NAMES[pack] || pack) + '"><span class="toggle-knob"></span></button>';
      testerList.appendChild(row);
      wireSwitch('toggle-own-' + pack, function (on) {
        ToddlTheme.setOwned(pack, on);
        syncThemePanel();
      });
    });
    document.getElementById('tester-tools').hidden = false;
  }

  function syncTester() {
    if (IS_NATIVE) return;
    Object.keys(ToddlStore.PACKS).forEach(function (pack) {
      syncToggle('toggle-own-' + pack, ToddlTheme.owns(pack));
    });
  }

  if (IS_NATIVE && btnUpdate) {
    btnUpdate.style.display = 'none';
    var hint = btnUpdate.parentNode.querySelector('.setting-hint');
    if (hint) hint.textContent = T('Updates arrive through the app store.');
  }

  function checkForUpdate() {
    if (!updateStatus) return;
    if (IS_NATIVE) { updateStatus.textContent = T('Version {v}', { v: VERSION }); return; }
    updateStatus.textContent = T('Checking for updates…');
    btnUpdate.classList.remove('is-ready');
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var latest = j && j.version;
        if (latest && latest !== VERSION) {
          updateStatus.textContent = T('Update available: {latest} (you have {v})', { latest: latest, v: VERSION });
          btnUpdate.classList.add('is-ready');
        } else {
          updateStatus.textContent = T('You have the latest version ({v})', { v: VERSION });
        }
      })
      .catch(function () {
        updateStatus.textContent = T('Offline — version {v}', { v: VERSION });
      });
  }

  function applyUpdate() {
    if (updateStatus) updateStatus.textContent = T('Updating…');
    var steps = [];
    if (window.caches) {
      steps.push(caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) { return caches.delete(k); }));
      }));
    }
    if (navigator.serviceWorker) {
      steps.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
        return Promise.all(regs.map(function (r) { return r.unregister(); }));
      }));
    }
    Promise.all(steps).catch(function () { /* best effort */ }).then(function () {
      // a fresh address so the page itself is not served from any cache
      window.location.replace(window.location.pathname + '?u=' + Date.now());
    });
  }

  if (btnUpdate) onTap(btnUpdate, applyUpdate);

  // Static markup (and the recorder's, built before this file ran)
  // goes into the chosen language in one pass.
  ToddlLang.apply(document.body);

  // Back from changing the language in the grown-ups menu: land where
  // the grown-up was.
  try {
    var reopen = sessionStorage.getItem(REOPEN_KEY);
    if (reopen) {
      sessionStorage.removeItem(REOPEN_KEY);
      openParents();
      showParentsTab(reopen);
    }
  } catch (e) { /* home screen is fine */ }

  // Back from an update: tidy the address again.
  if (/[?&]u=/.test(window.location.search) && window.history.replaceState) {
    window.history.replaceState(null, '', window.location.pathname);
  }

  /* ---------- Offline support ---------- */

  // the store apps already have every file on the device
  if (!IS_NATIVE && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () {
      // updateViaCache 'none': always look for a newer sw.js on the
      // network, so a new build is noticed within one launch
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () {
        // Offline caching is a nice-to-have; the app works without it.
      });
    });
  }
})();
