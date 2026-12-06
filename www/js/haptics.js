/* A short buzz under the finger, so a tap is felt as well as seen.
   In the app this goes through Capacitor's Haptics plugin (the only
   way to reach the iPhone's Taptic Engine); in a browser it falls back
   to navigator.vibrate, which Android has and iOS Safari ignores. */
(function () {
  'use strict';

  var VIBRATE_MS = { LIGHT: 12, MEDIUM: 25, HEAVY: 40 };

  // style: 'LIGHT', 'MEDIUM' or 'HEAVY'
  function impact(style) {
    style = style || 'MEDIUM';
    var C = window.Capacitor;
    var plugin = C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.Haptics;
    if (plugin) {
      plugin.impact({ style: style }).catch(function () { /* no haptics here */ });
      return;
    }
    if (navigator.vibrate) {
      try { navigator.vibrate(VIBRATE_MS[style] || VIBRATE_MS.MEDIUM); } catch (e) { /* ok */ }
    }
  }

  window.ToddlHaptics = { impact: impact };
})();
