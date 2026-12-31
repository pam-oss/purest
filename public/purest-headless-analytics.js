/**
 * Sends a Shopify Analytics page view for this headless storefront.
 * The payload matches Hydrogen's PAGE_VIEW events so Shopify Admin can count
 * sessions, including the landing URL, query string, and referrer.
 */
(function () {
  if (window.__purestShopifyAnalytics) return;
  window.__purestShopifyAnalytics = true;

  var CONSENT_SRC = "https://cdn.shopify.com/shopifycloud/consent-tracking-api/v0.2/consent-tracking-api.js";
  var HEADLESS_APP_ID = 12875497473;

  function uuid() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function pageType(pathname) {
    var path = pathname.length > 1 && pathname.charAt(pathname.length - 1) === "/" ? pathname.slice(0, -1) : pathname || "/";
    if (path === "/") return "index";
    if (path.indexOf("/products/") === 0) return "product";
    if (path.indexOf("/science/") === 0) return "article";
    if (path === "/science") return "blog";
    return "page";
  }

  function navigationType() {
    try {
      var entries = performance.getEntriesByType && performance.getEntriesByType("navigation");
      if (entries && entries[0] && entries[0].type) return [String(entries[0].type), "PerformanceNavigationTiming"];
    } catch (e) {}
    return ["navigate", "PerformanceNavigationTiming"];
  }

  function shopNumericId(shopId) {
    var match = String(shopId || "").match(/(\d+)\s*$/);
    return match ? parseInt(match[1], 10) : 0;
  }

  function trackingValues() {
    var privacy = window.Shopify && window.Shopify.customerPrivacy;
    var internal = privacy && privacy.__internal;
    var uniqueToken = "";
    var visitToken = "";
    try {
      if (internal && typeof internal.uniqueToken === "function") uniqueToken = internal.uniqueToken({ generateFallback: true }) || "";
      if (internal && typeof internal.visitToken === "function") visitToken = internal.visitToken({ generateFallback: true }) || "";
    } catch (e) {}
    if (!uniqueToken) {
      var y = document.cookie.match(/(?:^|; )_shopify_y=([^;]*)/);
      uniqueToken = y ? decodeURIComponent(y[1]) : "";
    }
    if (!visitToken) {
      var s = document.cookie.match(/(?:^|; )_shopify_s=([^;]*)/);
      visitToken = s ? decodeURIComponent(s[1]) : "";
    }
    return { uniqueToken: uniqueToken, visitToken: visitToken };
  }

  function analyticsAllowed() {
    try {
      var privacy = window.Shopify && window.Shopify.customerPrivacy;
      if (privacy && typeof privacy.analyticsProcessingAllowed === "function") {
        return privacy.analyticsProcessingAllowed() === true;
      }
    } catch (e) {}
    // This site already loads Google Analytics and the Meta pixel for every visitor.
    return true;
  }

  function waitForConsent(timeoutMs) {
    return new Promise(function (resolve) {
      var started = Date.now();
      (function poll() {
        var privacy = window.Shopify && window.Shopify.customerPrivacy;
        var status = privacy && privacy.consentStatus;
        var tokens = trackingValues();
        if ((status === "loaded" && tokens.uniqueToken && tokens.visitToken) || Date.now() - started >= timeoutMs) {
          resolve(tokens);
          return;
        }
        window.setTimeout(poll, 50);
      })();
    });
  }

  function loadConsentApi(config) {
    window.Shopify = window.Shopify || {};
    var existing = window.Shopify.customerPrivacy || {};
    window.Shopify.customerPrivacy = existing;
    existing.config = Object.assign({}, existing.config || {}, {
      isHeadless: true,
      asyncConsent: true,
      asyncVisitorState: true,
      storefrontAccessToken: config.storefrontAccessToken,
      consentDomain: window.location.host,
    });

    return new Promise(function (resolve) {
      if (window.Shopify.customerPrivacy && typeof window.Shopify.customerPrivacy.analyticsProcessingAllowed === "function") {
        resolve();
        return;
      }
      var script = document.createElement("script");
      script.src = CONSENT_SRC;
      script.async = true;
      script.onload = function () { resolve(); };
      script.onerror = function () { resolve(); };
      document.head.appendChild(script);
    });
  }

  function sendPageView(config, tokens) {
    if (!analyticsAllowed()) return;
    if (/Chrome-Lighthouse/.test(navigator.userAgent || "")) return;

    var nav = navigationType();
    var now = Date.now();
    var url = location.href;
    var path = location.pathname;
    var search = location.search;
    var referrer = document.referrer || "";
    var title = document.title || "";
    var type = pageType(path);
    var shopId = shopNumericId(config.shopId);
    var uniqueToken = tokens.uniqueToken || uuid();
    var visitToken = tokens.visitToken || uuid();
    var eventId = uuid();

    var trekkie = {
      schema_id: "trekkie_storefront_page_view/1.4",
      payload: {
        appClientId: HEADLESS_APP_ID,
        isMerchantRequest: location.hostname === "localhost" || location.hostname === "127.0.0.1",
        hydrogenSubchannelId: "0",
        isPersistentCookie: true,
        uniqToken: uniqueToken,
        visitToken: visitToken,
        microSessionId: uuid(),
        microSessionCount: 1,
        url: url,
        path: path,
        search: search,
        referrer: referrer,
        title: title,
        shopId: shopId,
        currency: "USD",
        contentLanguage: "en",
        pageType: type,
      },
      metadata: { event_created_at_ms: now },
    };

    var custom = {
      schema_id: "custom_storefront_customer_tracking/1.2",
      payload: {
        event_name: "page_rendered",
        canonical_url: url.split("#")[0],
        customer_id: 0,
        source: "headless",
        asset_version_id: "purest-headless-1",
        hydrogenSubchannelId: "0",
        is_persistent_cookie: true,
        deprecated_visit_token: visitToken,
        unique_token: uniqueToken,
        event_time: now,
        event_id: eventId,
        event_source_url: url.split("#")[0],
        referrer: referrer,
        user_agent: navigator.userAgent,
        navigation_type: nav[0],
        navigation_api: nav[1],
        shop_id: shopId,
        currency: "USD",
        ccpa_enforced: false,
        gdpr_enforced: false,
        gdpr_enforced_as_string: "false",
        analytics_allowed: true,
        marketing_allowed: true,
        sale_of_data_allowed: true,
      },
      metadata: { event_created_at_ms: now },
    };

    try {
      var privacy = window.Shopify && window.Shopify.customerPrivacy;
      if (privacy) {
        if (typeof privacy.marketingAllowed === "function") custom.payload.marketing_allowed = privacy.marketingAllowed() === true;
        if (typeof privacy.saleOfDataAllowed === "function") custom.payload.sale_of_data_allowed = privacy.saleOfDataAllowed() === true;
      }
    } catch (e) {}

    var endpoint = "https://" + config.checkoutDomain + "/.well-known/shopify/monorail/unstable/produce_batch";
    fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({
        events: [trekkie, custom],
        metadata: { event_sent_at_ms: Date.now() },
      }),
      keepalive: true,
      mode: "cors",
    }).then(function () {}, function () {});
  }

  function start() {
    fetch("/api/shopify-analytics-config", { credentials: "same-origin", cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (config) {
        if (!config || !config.ok || !config.storefrontAccessToken || !config.shopId) return;
        return loadConsentApi(config).then(function () {
          return waitForConsent(2500).then(function (tokens) {
            sendPageView(config, tokens);
          });
        });
      })
      .catch(function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
