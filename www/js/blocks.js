/* ============================================================
   Blocks — a 3D building sandbox. This small classic script is
   the app shell's handle on the game; the 3D world itself
   (three.js + cannon-es, ~180 KB gzipped) is loaded only the
   first time Blocks opens, so the other games start as fast as
   before.
   ============================================================ */

(function () {
  'use strict';

  // Carry the build stamp (?v=…) on to the lazily imported module.
  var src = (document.currentScript && document.currentScript.src) || '';
  var stamp = (src.split('?')[1] || '');
  var worldUrl = 'js/blocks-world.js' + (stamp ? '?' + stamp : '');

  var loading = null;
  var activeStage = null;

  function load() {
    if (!loading) {
      loading = import(new URL(worldUrl, document.baseURI).href).catch(function (e) {
        loading = null;   // let the next visit try again
        throw e;
      });
    }
    return loading;
  }

  function start(stageEl) {
    activeStage = stageEl;
    stageEl.classList.add('is-loading');
    load().then(function (world) {
      stageEl.classList.remove('is-loading');
      // The child may already have left while it loaded.
      if (activeStage === stageEl) world.start(stageEl);
    }).catch(function () {
      stageEl.classList.remove('is-loading');
    });
  }

  function stop() {
    var stageEl = activeStage;
    activeStage = null;
    if (!loading) return;
    loading.then(function (world) { world.stop(stageEl); }).catch(function () {});
  }

  window.ToddlBlocks = { start: start, stop: stop };
})();
