/**
 * Meta Pixel plus the matching Conversions API PageView.
 * Used by static HTML pages that do not go through the Astro layout.
 */
(function () {
  if (window.__purestMetaLoaded) return;
  window.__purestMetaLoaded = true;

  var pixelId = "1620730405294374";

  function readCookie(name) {
    var match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
    if (!match) return "";
    try {
      return decodeURIComponent(match[1]);
    } catch (e) {
      return match[1];
    }
  }

  function eventId() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function fbclid() {
    try {
      return new URLSearchParams(location.search).get("fbclid") || "";
    } catch (e) {
      return "";
    }
  }

  !(function (f, b, e, v, n, t, s) {
    if (f.fbq) return;
    n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n;
    n.push = n;
    n.loaded = !0;
    n.version = "2.0";
    n.queue = [];
    t = b.createElement(e);
    t.async = !0;
    t.src = v;
    s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
  })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");

  window.fbq("init", pixelId);

  var allowed = { PageView: 1, ViewContent: 1, AddToCart: 1, InitiateCheckout: 1 };

  window.purestTrackMeta = function (eventName, customData) {
    try {
      if (!allowed[eventName]) return Promise.resolve();
      var id = eventId();
      window.fbq("track", eventName, customData || {}, { eventID: id });
      var clickId = fbclid();
      return fetch("/api/meta-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        credentials: "same-origin",
        body: JSON.stringify({
          event_name: eventName,
          event_id: id,
          event_source_url: location.href.split("#")[0],
          custom_data: customData || {},
          fbp: readCookie("_fbp") || undefined,
          fbc: readCookie("_fbc") || undefined,
          fbclid: clickId || undefined,
        }),
      }).then(
        function () {},
        function () {},
      );
    } catch (e) {
      return Promise.resolve();
    }
  };

  window.purestTrackMeta("PageView");
})();
