/* ============================================================
   Store — the one thing Toddl sells: a thank-you pack that adds
   green Santa hats to the (free) Christmas theme.

   Purchases only exist inside the App Store / Google Play builds,
   where the native shell carries the @capgo/native-purchases
   plugin. On the web there is no store, and this module simply
   says so. Nothing here ever locks a feature: the pack is a
   non-consumable, bought once, restorable on a new device.
   ============================================================ */

(function () {
  'use strict';

  // Create this exact id as a non-consumable in App Store Connect and
  // as a one-time product in Google Play Console.
  var PRODUCT = 'toddl_christmas_green_hats';
  var FALLBACK_PRICE = '$0.99';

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

  // A completed, un-refunded purchase of the pack?
  function isOurs(tx) {
    if (!tx || tx.productIdentifier !== PRODUCT) return false;
    if (tx.revocationDate) return false;                                  // iOS refund
    if (tx.purchaseState != null && String(tx.purchaseState) !== '1') return false;   // Android: 1 = purchased
    return true;
  }

  function owned() {
    return call('getPurchases', { productType: 'inapp' }).then(function (r) {
      var list = (r && r.purchases) || [];
      for (var i = 0; i < list.length; i++) if (isOurs(list[i])) return true;
      return false;
    });
  }

  window.ToddlStore = {
    PRODUCT: PRODUCT,
    available: function () { return !!native(); },

    // The store's own localized price, e.g. "$0.99" or "0,99 €".
    price: function () {
      return call('getProduct', { productIdentifier: PRODUCT, productType: 'inapp' })
        .then(function (r) {
          var p = r && r.product;
          return (p && p.priceString) || FALLBACK_PRICE;
        })
        .catch(function () { return FALLBACK_PRICE; });
    },

    // Opens the store's purchase sheet. Resolves true when the pack is
    // bought, false when the grown-up backs out or it is still pending.
    buy: function () {
      return call('purchaseProduct', {
        productIdentifier: PRODUCT, productType: 'inapp', quantity: 1
      }).then(function (tx) { return isOurs(tx); });
    },

    // Already bought on this account? (new phone, reinstall)
    restore: function () {
      return call('restorePurchases').catch(function () { /* Android has nothing to sync */ })
        .then(owned);
    },

    owned: owned
  };
})();
