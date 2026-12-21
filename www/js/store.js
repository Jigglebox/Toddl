/* ============================================================
   Store — Toddl's add-ons, each a non-consumable bought once and
   restorable on a new device:
     green     green Santa hats beside the red ones (Christmas)
     birthday  the Birthday theme (name in the title, a recorded
               birthday message)
     voice     Your voice: record your own voice for every line

   Purchases only exist inside the App Store / Google Play builds,
   where the native shell carries the @capgo/native-purchases
   plugin. On the web there is no store, and this module simply
   says so.
   ============================================================ */

(function () {
  'use strict';

  // Create these exact ids as non-consumables in App Store Connect and
  // as one-time products in Google Play Console.
  var PACKS = {
    green:    { id: 'toddl_christmas_green_hats', price: '$0.99' },
    birthday: { id: 'toddl_birthday_theme',       price: '$0.99' },
    voice:    { id: 'toddl_your_voice',           price: '$2.99' }
  };

  function native() {
    var C = window.Capacitor;
    if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) return null;
    return C;
  }

  function call(method, opts) {
    var C = native();
    if (!C) return Promise.reject(new Error('no-store'));
    try {
      var plugin = C.Plugins && C.Plugins.NativePurchases;
      if (plugin && typeof plugin[method] === 'function') return plugin[method](opts || {});
      if (typeof C.nativePromise === 'function') return C.nativePromise('NativePurchases', method, opts || {});
    } catch (e) {
      return Promise.reject(e);
    }
    return Promise.reject(new Error('no-store'));
  }

  // A completed, un-refunded purchase of this pack?
  function isPack(tx, pack) {
    if (!tx || !PACKS[pack] || tx.productIdentifier !== PACKS[pack].id) return false;
    if (tx.revocationDate) return false;                                  // iOS refund
    if (tx.purchaseState != null && String(tx.purchaseState) !== '1') return false;   // Android: 1 = purchased
    return true;
  }

  // Every pack this store account owns: { green: bool, birthday: bool }
  function owned() {
    return call('getPurchases', { productType: 'inapp' }).then(function (r) {
      var list = (r && r.purchases) || [];
      var mine = {};
      Object.keys(PACKS).forEach(function (pack) {
        mine[pack] = list.some(function (tx) { return isPack(tx, pack); });
      });
      return mine;
    });
  }

  window.ToddlStore = {
    PACKS: PACKS,
    available: function () { return !!native(); },

    // The store's own localized price, e.g. "$0.99" or "0,99 €".
    price: function (pack) {
      return call('getProduct', { productIdentifier: PACKS[pack].id, productType: 'inapp' })
        .then(function (r) {
          var p = r && r.product;
          return (p && p.priceString) || PACKS[pack].price;
        })
        .catch(function () { return PACKS[pack].price; });
    },

    // Opens the store's purchase sheet. Resolves true when the pack is
    // bought, false when the grown-up backs out or it is still pending.
    buy: function (pack) {
      return call('purchaseProduct', {
        productIdentifier: PACKS[pack].id, productType: 'inapp', quantity: 1
      }).then(function (tx) { return isPack(tx, pack); });
    },

    // Already bought on this account? (new phone, reinstall)
    restore: function () {
      return call('restorePurchases').catch(function () { /* Android has nothing to sync */ })
        .then(owned);
    },

    owned: owned
  };
})();
