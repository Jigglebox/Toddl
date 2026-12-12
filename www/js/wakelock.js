/* Keep the screen awake while Toddl is open, so a toddler watching
   bubbles drift isn't interrupted by the phone dimming and locking.
   In the app this goes through the KeepAwake plugin (FLAG_KEEP_SCREEN_ON
   on Android, idleTimerDisabled on iOS); in a browser it uses the
   Screen Wake Lock API. Browsers drop the lock whenever the page is
   hidden, so it is asked for again on every return and on the next
   tap (Safari only grants it from a user gesture). On by default. */
(function () {
  'use strict';

  var KEY = 'toddl-keep-awake';
  var enabled = true;
  var webLock = null;

  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (typeof saved === 'boolean') enabled = saved;
  } catch (e) { /* first run or private mode — default is fine */ }

  function nativePlugin() {
    var C = window.Capacitor;
    return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.KeepAwake;
  }

  function ignore() { /* unsupported here — the screen just sleeps as usual */ }

  function apply() {
    var plugin = nativePlugin();
    if (plugin) {
      (enabled ? plugin.keepAwake() : plugin.allowSleep()).catch(ignore);
      return;
    }
    if (!('wakeLock' in navigator)) return;
    if (!enabled) {
      if (webLock) { webLock.release().catch(ignore); webLock = null; }
      return;
    }
    if (webLock || document.hidden) return;
    navigator.wakeLock.request('screen').then(function (lock) {
      webLock = lock;
      lock.addEventListener('release', function () {
        if (webLock === lock) webLock = null;
      });
    }).catch(ignore);
  }

  function isEnabled() { return enabled; }

  function setEnabled(value) {
    enabled = !!value;
    try { localStorage.setItem(KEY, JSON.stringify(enabled)); } catch (e) { /* private mode */ }
    apply();
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) apply();
  });
  document.addEventListener('pointerdown', function () {
    if (enabled && !webLock && !nativePlugin()) apply();
  }, true);

  apply();

  window.ToddlWakeLock = { isEnabled: isEnabled, setEnabled: setEnabled };
})();
