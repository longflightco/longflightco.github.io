/* LongFlight: shared UI behaviors */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Page-load fade ---------- */
  document.documentElement.classList.remove("no-js");
  window.addEventListener("DOMContentLoaded", function () {
    document.body.classList.add("is-ready");
  });

  /* ---------- Nav: transparent → solid on scroll ---------- */
  var nav = document.querySelector(".nav");
  var hero = document.querySelector("[data-hero]");
  var heroIsDark = hero && hero.hasAttribute("data-hero-dark");

  function onScroll() {
    if (!nav) return;
    var solid = window.scrollY > 24;
    nav.classList.toggle("is-solid", solid);
    if (heroIsDark) {
      // Only treat nav as "over dark" while the dark hero is still behind it.
      var overHero = window.scrollY < (hero.offsetHeight - 90);
      nav.classList.toggle("is-over-dark", overHero && !solid);
    }
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- Mobile menu ---------- */
  var toggle = document.querySelector(".nav__toggle");
  var mobile = document.querySelector(".nav__mobile");
  function setMenu(open) {
    document.body.classList.toggle("menu-open", open);
    if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
    document.body.style.overflow = open ? "hidden" : "";
  }
  if (toggle) {
    toggle.addEventListener("click", function () {
      setMenu(!document.body.classList.contains("menu-open"));
    });
  }
  if (mobile) {
    mobile.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () { setMenu(false); });
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && document.body.classList.contains("menu-open")) setMenu(false);
  });

  /* ---------- Reveal on scroll ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Current year ---------- */
  var yr = document.querySelectorAll("[data-year]");
  yr.forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ---------- On-site cart (checks out to Shopify) ---------- */
  // The cart lives in the browser (localStorage) so shoppers can collect items
  // across pages, then check out all at once via one Shopify multi-item link:
  //   https://SHOP_DOMAIN/cart/{v1}:{q1},{v2}:{q2},...
  // If the store ever moves domains, change ONLY this line.
  var SHOP_DOMAIN = "shop.longflight.shop";
  var CART_KEY = "lf_cart_v1";

  // WELCOME10 runs until Dec 31, 2026 at 11:59 PM Eastern (the end date set in
  // Shopify). After that the countdown, bag note and set-page line disappear
  // and checkout stops adding the code. Change both here AND in Shopify.
  var PROMO_END = Date.parse("2027-01-01T04:59:00Z");
  function promoActive() { return Date.now() < PROMO_END; }
  // Made-to-order arrival window: about 2 to 4 weeks from today.
  function mtoWindow() {
    var M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    function f(days) { var d = new Date(); d.setDate(d.getDate() + days); return M[d.getMonth()] + " " + d.getDate(); }
    return f(14) + " \u2013 " + f(28);
  }
  // Nov 20 to Dec 25: a 2-week minimum means orders land after Christmas.
  function beforeXmas() { var d = new Date(), m = d.getMonth(), day = d.getDate(); return (m === 10 && day >= 20) || (m === 11 && day <= 25); }
  function promoLeft(withSecs) {
    var ms = Math.max(0, PROMO_END - Date.now());
    var d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24,
        m = Math.floor(ms / 6e4) % 60, sec = Math.floor(ms / 1e3) % 60;
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    return d + "d " + p2(h) + "h " + p2(m) + "m" + (withSecs ? " " + p2(sec) + "s" : "");
  }

  function readCart() {
    try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; }
    catch (e) { return []; }
  }
  function writeCart(items) {
    try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch (e) {}
  }
  function cartCount(items) {
    return items.reduce(function (n, it) { return n + it.qty; }, 0);
  }
  function money(n) { return "$" + (Math.round(n * 100) / 100).toFixed(2); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Currency: base prices are CAD; USD is a display conversion using the exact
  // fixed prices set in Shopify Markets. Checkout currency is still decided by
  // Shopify from the shopper's location.
  var CUR_KEY = "lf_currency";
  // No saved choice yet: show USD to shoppers whose device is set to a US time
  // zone (Canadian and all other zones keep CAD). The toggle still overrides it.
  var CA_TZ = /^America\/(Toronto|Montreal|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Swift_Current|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Dawson|Dawson_Creek|Fort_Nelson|Creston|Yellowknife|Inuvik|Iqaluit|Rankin_Inlet|Resolute|Cambridge_Bay|Atikokan|Blanc-Sablon|Nipigon|Thunder_Bay|Rainy_River|Pangnirtung)$/;
  var US_TZ = /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Juneau|Sitka|Yakutat|Nome|Metlakatla|Adak|Boise|Detroit|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)|Pacific\/Honolulu|US\/.+)$/;
  function guessCur() {
    try { var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; if (!CA_TZ.test(tz) && US_TZ.test(tz)) return "USD"; } catch (e) {}
    return "CAD";
  }
  function getCur() {
    try { var v = localStorage.getItem(CUR_KEY); if (v === "USD" || v === "CAD") return v; } catch (e) {}
    return guessCur();
  }
  var USD_UNIT = { "84.99": 61, "59.99": 43, "129.99": 93, "90.99": 65, "74.99": 54, "55.99": 40, "44.99": 33, "69.99": 50, "54.99": 40, "104.99": 75 };
  function convertUnit(n) {
    if (getCur() === "USD") { var u = USD_UNIT[(Math.round(n * 100) / 100).toFixed(2)]; return (u != null) ? u : n; }
    return n;
  }

  var drawer, overlay, itemsEl, subtotalEl, footEl;

  function buildDrawer() {
    overlay = document.createElement("div");
    overlay.className = "cart-overlay";
    drawer = document.createElement("aside");
    drawer.className = "cart-drawer";
    drawer.setAttribute("aria-label", "Shopping bag");
    drawer.setAttribute("aria-hidden", "true");
    drawer.innerHTML =
      '<div class="cart-drawer__head"><h2>Your bag</h2>' +
        '<button class="cart-drawer__close" type="button" aria-label="Close bag">&times;</button></div>' +
      '<div class="cart-drawer__body"></div>' +
      '<div class="cart-drawer__foot">' +
        '<div class="cart-drawer__row"><span>Subtotal</span><span class="cart-drawer__subtotal">$0.00</span></div>' +
        '<div class="cart-promo" data-promo>' +
          '<div class="cart-promo__top"><strong>First order: 10% off</strong><span>Ends in <span data-promo-left></span></span></div>' +
          '<div class="cart-promo__row"><span>First-order total</span><span class="cart-promo__total" data-promo-total></span></div>' +
          '<p class="cart-promo__sub">You save <span data-promo-save></span>. Code WELCOME10 is applied automatically at checkout.</p>' +
        '</div>' +
        '<p class="cart-arrival" data-cart-arrival hidden></p>' +
        '<p class="cart-drawer__note">Free shipping to Canada and the USA. No hidden fees.</p>' +
        '<button class="btn cart-drawer__checkout" type="button">Checkout</button>' +
        '<button class="cart-drawer__continue" type="button">Continue shopping</button>' +
      '</div>';
    document.body.appendChild(overlay);
    document.body.appendChild(drawer);
    itemsEl = drawer.querySelector(".cart-drawer__body");
    subtotalEl = drawer.querySelector(".cart-drawer__subtotal");
    footEl = drawer.querySelector(".cart-drawer__foot");

    overlay.addEventListener("click", closeCart);
    drawer.querySelector(".cart-drawer__close").addEventListener("click", closeCart);
    drawer.querySelector(".cart-drawer__continue").addEventListener("click", closeCart);
    drawer.querySelector(".cart-drawer__checkout").addEventListener("click", checkout);
    itemsEl.addEventListener("click", function (e) {
      var row = e.target.closest("[data-id]");
      if (!row) return;
      var id = row.getAttribute("data-id");
      if (e.target.closest("[data-cart-remove]")) bumpQty(id, -1e9);
      else if (e.target.closest("[data-cart-inc]")) bumpQty(id, 1);
      else if (e.target.closest("[data-cart-dec]")) bumpQty(id, -1);
    });
  }

  function openCart() { if (drawer) { renderCart(); document.body.classList.add("cart-open"); drawer.setAttribute("aria-hidden", "false"); document.body.style.overflow = "hidden"; } }
  function closeCart() { if (drawer) { document.body.classList.remove("cart-open"); drawer.setAttribute("aria-hidden", "true"); document.body.style.overflow = ""; } }

  function renderCount() {
    var n = cartCount(readCart());
    document.querySelectorAll("[data-cart-count]").forEach(function (c) { c.textContent = n; });
  }

  function renderCart() {
    var items = readCart();
    if (!items.length) {
      itemsEl.innerHTML = '<p class="cart-empty">Your bag is empty.</p>';
      footEl.classList.add("is-empty");
      subtotalEl.textContent = money(0);
      renderCount();
      return;
    }
    footEl.classList.remove("is-empty");
    var sub = 0;
    itemsEl.innerHTML = items.map(function (it) {
      sub += convertUnit(it.price) * it.qty;
      var img = it.image ? '<a class="cart-item__img" href="' + esc(it.url) + '"><img src="' + esc(it.image) + '" alt="" /></a>' : '<span class="cart-item__img"></span>';
      return '<div class="cart-item" data-id="' + esc(it.id) + '">' +
        img +
        '<div class="cart-item__info">' +
          '<a class="cart-item__name" href="' + esc(it.url) + '">' + esc(it.name) + '</a>' +
          (it.variant ? '<div class="cart-item__variant">' + esc(it.variant) + '</div>' : '') +
          '<div class="cart-item__ctl">' +
            '<div class="cart-qty">' +
              '<button type="button" data-cart-dec aria-label="Decrease quantity">&minus;</button>' +
              '<span class="cart-qty__v">' + it.qty + '</span>' +
              '<button type="button" data-cart-inc aria-label="Increase quantity">+</button>' +
            '</div>' +
            '<span class="cart-item__price">' + money(convertUnit(it.price) * it.qty) + '</span>' +
          '</div>' +
        '</div>' +
        '<button class="cart-item__remove" type="button" data-cart-remove aria-label="Remove item">Remove</button>' +
      '</div>';
    }).join("");
    subtotalEl.textContent = money(sub);
    // Shopify rounds the 10% down to the cent (129.99 -> 12.99 off), so match it.
    var subC = Math.round(sub * 100), offC = Math.floor(subC / 10);
    var tEl = drawer.querySelector("[data-promo-total]"), sEl = drawer.querySelector("[data-promo-save]");
    if (tEl) tEl.textContent = money((subC - offC) / 100);
    if (sEl) sEl.textContent = money(offC / 100);
    var arr = drawer.querySelector("[data-cart-arrival]");
    if (arr) {
      var hasMTO = items.some(function (it) { return /flightmode/i.test(it.name + " " + it.url); });
      arr.hidden = !hasMTO;
      if (hasMTO) arr.innerHTML = '<strong>FlightMode is made to order.</strong> Order today and it arrives about <strong>' + mtoWindow() + '</strong>' + (beforeXmas() ? ', after December 25.' : '.');
    }
    renderCount();
  }

  function addItem(item) {
    var items = readCart(), found = null;
    for (var i = 0; i < items.length; i++) { if (items[i].id === item.id) { found = items[i]; break; } }
    if (found) found.qty += item.qty; else items.push(item);
    writeCart(items);
    renderCount();
  }
  function bumpQty(id, delta) {
    var items = readCart();
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === id) {
        items[i].qty += delta;
        if (items[i].qty < 1) items.splice(i, 1);
        break;
      }
    }
    writeCart(items);
    renderCart();
  }
  function checkout() {
    var items = readCart();
    if (!items.length) return;
    var path = items.map(function (it) { return it.id + ":" + it.qty; }).join(",");
    // No InitiateCheckout here: Shopify's checkout fires it (with price) on
    // shop.longflight.shop. Sending it from this site too double-counted it.
    // WELCOME10 = 10% off, one use per customer (first order). Shopify applies it from the link.
    var q = [];
    if (promoActive()) q.push("discount=WELCOME10");
    // Hand the Meta click id to Shopify's own pixel so it can re-attach this
    // purchase to the ad click, since that cookie doesn't cross domains.
    var fbclid = window.lfFbclid && window.lfFbclid();
    if (fbclid) q.push("fbclid=" + encodeURIComponent(fbclid));
    var url = "https://" + SHOP_DOMAIN + "/cart/" + path + (q.length ? "?" + q.join("&") : "");
    window.location.href = url;
  }

  buildDrawer();
  renderCount();

  /* ---------- WELCOME10 countdown (banner, bag, set page) ---------- */
  (function promoCountdown() {
    var announce = document.querySelector(".announce");
    var bannerSpans = Array.prototype.filter.call(
      document.querySelectorAll(".announce__track span"),
      function (el) { return el.textContent.indexOf("WELCOME10") !== -1; });
    var srOnly = document.querySelector(".announce .sr-only");
    // While the offer runs, the banner stops scrolling and shows one fixed,
    // larger line with the countdown. After the deadline the old marquee
    // (free shipping + guarantee) comes back.
    var promoLine = null;
    if (announce && promoActive()) {
      promoLine = document.createElement("p");
      promoLine.className = "announce__promo";
      promoLine.setAttribute("aria-hidden", "true");
      promoLine.innerHTML = '<span class="announce__long">10% off your first order \u00b7 code WELCOME10 \u00b7 </span>' +
        '<span class="announce__short">10% off first order \u00b7 </span>ends in <span data-promo-left></span>';
      announce.insertBefore(promoLine, announce.firstChild);
      announce.classList.add("is-promo");
    }
    function tick() {
      if (!promoActive()) {
        bannerSpans.forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
        if (promoLine && promoLine.parentNode) promoLine.parentNode.removeChild(promoLine);
        if (announce) announce.classList.remove("is-promo");
        if (srOnly) srOnly.textContent = "Free shipping to Canada and the USA. 14-day money-back guarantee.";
        document.querySelectorAll("[data-promo]").forEach(function (el) { el.hidden = true; });
        return false;
      }
      var left = promoLeft(true);
      document.querySelectorAll("[data-promo-left]").forEach(function (el) { el.textContent = left; });
      return true;
    }
    if (srOnly && promoActive()) srOnly.textContent = "10% off your first order with code WELCOME10, until December 31. Free shipping to Canada and the USA.";
    if (tick()) { var t = setInterval(function () { if (!tick()) clearInterval(t); }, 1000); }
  })();

  // Bag button(s) open the on-site drawer, never navigate away to Shopify.
  document.querySelectorAll(".nav__cart").forEach(function (el) {
    el.style.cursor = "pointer";
    el.addEventListener("click", function (e) { e.preventDefault(); openCart(); });
  });
  // Mobile menu "Bag (N)" line also opens the drawer.
  var mfoot = document.querySelector(".nav__mobile-foot [data-cart-count]");
  if (mfoot && mfoot.parentElement) {
    mfoot.parentElement.style.cursor = "pointer";
    mfoot.parentElement.addEventListener("click", function () { setMenu(false); openCart(); });
  }
  // Arriving via ?cart=open (e.g. the "Bag" link on Shopify's checkout, which we
  // redirect back here) lands the shopper on our site with the bag showing.
  if (/[?&]cart=open\b/.test(window.location.search)) {
    openCart();
    if (window.history && history.replaceState) {
      history.replaceState(null, "", window.location.pathname + window.location.hash);
    }
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && document.body.classList.contains("cart-open")) closeCart();
  });

  // PDP: selected option(s) → exact Shopify variant → add to the on-site bag.
  // Reads every option group (Colour + size selectors) in DOM order and joins
  // them into the variant key, e.g. "Grey|M|L" or "Grey|M" or "M".
  var lfVariants = document.querySelector("[data-lf-variants]");
  if (lfVariants) {
    var VMAP = null;
    try { VMAP = JSON.parse(lfVariants.textContent); } catch (e) { VMAP = null; }
    if (VMAP) {
      var optionGroups = Array.prototype.slice.call(document.querySelectorAll(".pdp__info .sizes"));
      var selectedParts = function () {
        return optionGroups.map(function (g) {
          var b = g.querySelector('[aria-pressed="true"]');
          return b ? b.textContent.trim() : null;
        });
      };
      var selectedVariant = function () {
        var parts = selectedParts();
        if (parts.indexOf(null) !== -1) return null;
        return VMAP[parts.join("|")] || null;
      };
      var currentQty = function () {
        var i = document.querySelector("[data-qty-input]");
        var v = i ? parseInt(i.value, 10) : 1;
        return (isNaN(v) || v < 1) ? 1 : v;
      };
      var pdpName = function () {
        var h = document.querySelector(".pdp__info h1");
        return h ? h.textContent.trim() : "Item";
      };
      // Capture the CAD price now (before any USD display swap) so the cart
      // always stores the base CAD price regardless of the display currency.
      var pdpPriceCad = (function () {
        var p = document.querySelector(".pdp__price");
        var m = p && p.textContent.match(/\$([0-9]+(?:\.[0-9]{1,2})?)/);
        return m ? parseFloat(m[1]) : 0;
      })();
      var pdpImage = function () {
        // A page can force a specific cart thumbnail (e.g. the clean white-background
        // flat) so the bag never shows a cover-cropped model shot as the hero.
        var override = document.querySelector("[data-cart-image]");
        if (override) {
          var ci = override.getAttribute("data-cart-image");
          if (ci) return ci;
        }
        var hero = document.querySelector(".pdp__gallery .media.is-hero img");
        if (!hero) {
          var vis = Array.prototype.slice.call(document.querySelectorAll(".pdp__gallery .media"))
            .filter(function (m) { return m.style.display !== "none"; });
          hero = (vis[0] && vis[0].querySelector("img")) || document.querySelector(".pdp__gallery img");
        }
        return hero ? hero.getAttribute("src") : "";
      };
      document.querySelectorAll("[data-add-to-cart]").forEach(function (btn) {
        btn.addEventListener("click", function (e) {
          e.preventDefault();
          var v = selectedVariant();
          if (!v) return;
          var parts = selectedParts().filter(Boolean);
          var qty = currentQty();
          addItem({
            id: String(v),
            name: pdpName(),
            variant: parts.join(" / "),
            price: pdpPriceCad,
            qty: qty,
            image: pdpImage(),
            url: (window.location.pathname.split("/").pop() || "index.html")
          });
          if (window.fbq) {
            fbq("track", "AddToCart", {
              content_ids: [String(v)],
              content_type: "product",
              currency: "CAD",
              value: pdpPriceCad * qty
            });
          }
          openCart();
        });
      });
    }
  }

  /* ---------- Currency toggle: CAD (base) / USD display ---------- */
  (function currencyToggle() {
    var USD_TEXT = [
      ["$84.99", "$61.00"], ["$59.99", "$43.00"], ["$144.98", "$104.00"], ["$129.99", "$93.00"],
      ["$100.98", "$73.00"], ["$90.99", "$65.00"], ["$74.99", "$54.00"],
      ["$55.99", "$40.00"], ["$44.99", "$33.00"],
      ["$69.99", "$50.00"], ["$54.99", "$40.00"], ["$104.99", "$75.00"], ["$124.98", "$90.00"],
      ["CAD", "USD"]
    ];
    function toUsd(s) { for (var i = 0; i < USD_TEXT.length; i++) { s = s.split(USD_TEXT[i][0]).join(USD_TEXT[i][1]); } return s; }
    // Cache price-bearing text nodes (skip the cart drawer + the toggle itself).
    var priceNodes = [];
    var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
    var node;
    while ((node = walk.nextNode())) {
      var v = node.nodeValue;
      if (!(/\$\s?\d/.test(v) || /\bCAD\b/.test(v))) continue;
      if (node.parentElement && node.parentElement.closest(".cart-drawer, .cart-overlay, .nav__currency, [data-usd]")) continue;
      priceNodes.push({ node: node, cad: v });
    }
    // Elements with explicit data-cad / data-usd amounts (e.g. set "add for $X more") swap directly.
    var pairNodes = Array.prototype.slice.call(document.querySelectorAll("[data-usd][data-cad]"));
    function applyText() {
      var usd = getCur() === "USD";
      priceNodes.forEach(function (p) { p.node.nodeValue = usd ? toUsd(p.cad) : p.cad; });
      pairNodes.forEach(function (el) { el.textContent = el.getAttribute(usd ? "data-usd" : "data-cad"); });
    }
    var btn = null;
    function updateBtn() { if (btn) btn.textContent = getCur() === "USD" ? "USD $" : "CAD $"; }
    var right = document.querySelector(".nav__right");
    if (right) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nav__currency";
      btn.setAttribute("aria-label", "Change currency");
      btn.addEventListener("click", function () {
        var next = getCur() === "USD" ? "CAD" : "USD";
        try { localStorage.setItem(CUR_KEY, next); } catch (e) {}
        applyText(); updateBtn();
        if (drawer) renderCart();
      });
      right.insertBefore(btn, right.firstChild);
    }
    applyText(); updateBtn();
  })();

  /* ---------- Product option toggles ---------- */
  function groupToggle(selector) {
    document.querySelectorAll(selector).forEach(function (group) {
      var items = group.querySelectorAll("[aria-pressed]");
      items.forEach(function (item) {
        item.addEventListener("click", function () {
          items.forEach(function (i) { i.setAttribute("aria-pressed", "false"); });
          item.setAttribute("aria-pressed", "true");
        });
      });
    });
  }
  groupToggle(".sizes");

  /* ---------- Size-chart modal ---------- */
  document.querySelectorAll("[data-sizechart-open]").forEach(function (btn) {
    var dlg = document.getElementById(btn.getAttribute("data-sizechart-open"));
    if (!dlg) return;
    btn.addEventListener("click", function () {
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
    });
    dlg.querySelectorAll("[data-dialog-close]").forEach(function (c) {
      c.addEventListener("click", function () { dlg.close ? dlg.close() : dlg.removeAttribute("open"); });
    });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) (dlg.close ? dlg.close() : dlg.removeAttribute("open")); });
  });

  /* ---------- Quantity stepper ---------- */
  document.querySelectorAll("[data-qty]").forEach(function (q) {
    var input = q.querySelector("[data-qty-input]");
    var dec = q.querySelector("[data-qty-dec]");
    var inc = q.querySelector("[data-qty-inc]");
    function clampVal() {
      var v = parseInt(input.value, 10);
      if (isNaN(v) || v < 1) v = 1;
      input.value = v;
    }
    if (dec) dec.addEventListener("click", function () { input.value = Math.max(1, (parseInt(input.value, 10) || 1) - 1); });
    if (inc) inc.addEventListener("click", function () { input.value = (parseInt(input.value, 10) || 1) + 1; });
    if (input) input.addEventListener("change", clampVal);
  });

  /* ---------- Product gallery: thumb → main swap ---------- */
  var pdpMain = document.querySelector("[data-pdp-main]");
  var thumbs = document.querySelectorAll("[data-pdp-thumb]");
  if (pdpMain && thumbs.length) {
    thumbs.forEach(function (t) {
      t.addEventListener("click", function () {
        var src = t.getAttribute("data-src");
        if (!src) return;
        pdpMain.src = src;
        thumbs.forEach(function (x) { x.setAttribute("aria-current", "false"); });
        t.setAttribute("aria-current", "true");
      });
    });
  }

  /* ---------- PDP image gallery: mobile dots + optional colour swap ---------- */
  var gallery = document.querySelector(".pdp__gallery");
  if (gallery) {
    var allSlides = Array.prototype.slice.call(gallery.querySelectorAll(".media"));
    var isColorGallery = gallery.hasAttribute("data-color-gallery");

    var visibleSlides = function () {
      return allSlides.filter(function (m) { return m.style.display !== "none"; });
    };
    var slideOffset = function (slide) {
      return slide.getBoundingClientRect().left - gallery.getBoundingClientRect().left + gallery.scrollLeft;
    };

    // Build (or rebuild) the mobile pagination dots for the currently-visible slides.
    var dots = null, dotBtns = [];
    var buildDots = function () {
      if (dots && dots.parentNode) dots.parentNode.removeChild(dots);
      dots = null; dotBtns = [];
      var slides = visibleSlides();
      if (slides.length < 2) return;
      dots = document.createElement("div");
      dots.className = "pdp__dots";
      dots.setAttribute("aria-label", "Product image navigation");
      slides.forEach(function (slide, i) {
        var b = document.createElement("button");
        b.type = "button";
        b.setAttribute("aria-label", "View image " + (i + 1) + " of " + slides.length);
        b.setAttribute("aria-current", i === 0 ? "true" : "false");
        b.addEventListener("click", function () {
          gallery.scrollTo({ left: slideOffset(slide), behavior: "smooth" });
        });
        dots.appendChild(b);
      });
      gallery.insertAdjacentElement("afterend", dots);
      dotBtns = dots.querySelectorAll("button");
    };

    // Colour swap: show only the chosen colour's media; the first visible one is the hero.
    var applyColour = function (color) {
      color = color.toLowerCase();
      allSlides.forEach(function (m) {
        var c = m.getAttribute("data-color");
        m.style.display = (!c || c === color) ? "" : "none";
        m.classList.remove("is-hero");
      });
      var vis = visibleSlides();
      if (vis[0]) vis[0].classList.add("is-hero");
      gallery.scrollLeft = 0;
      buildDots();
    };

    if (isColorGallery) {
      var colourGroup = document.querySelector('.sizes[aria-label="Colour"]');
      var pressed = colourGroup && colourGroup.querySelector('[aria-pressed="true"]');
      applyColour(pressed ? pressed.textContent.trim() : "grey");
      if (colourGroup) {
        colourGroup.querySelectorAll("button").forEach(function (btn) {
          btn.addEventListener("click", function () { applyColour(btn.textContent.trim()); });
        });
      }
    } else {
      buildDots();
    }

    var ticking = false;
    gallery.addEventListener("scroll", function () {
      if (ticking || !dots) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        var slides = visibleSlides();
        var gLeft = gallery.getBoundingClientRect().left;
        var idx = 0, min = Infinity;
        slides.forEach(function (s, i) {
          var d = Math.abs(s.getBoundingClientRect().left - gLeft);
          if (d < min) { min = d; idx = i; }
        });
        dotBtns.forEach(function (d, i) { d.setAttribute("aria-current", i === idx ? "true" : "false"); });
      });
    }, { passive: true });
  }

  /* ---------- Mobile floating buy bar (PDP) ---------- */
  var buybar = document.querySelector(".buybar");
  var mobileBar = document.querySelector(".addbar-mobile");
  if (buybar && mobileBar && "IntersectionObserver" in window) {
    var barObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        // Show floating bar once the inline buybar has scrolled out of view.
        mobileBar.classList.toggle("is-visible", !entry.isIntersecting && window.innerWidth < 960);
      });
    }, { threshold: 0 });
    barObserver.observe(buybar);
  }

  /* ---------- "Get 10% off" email pop-up (WELCOME10) ---------- */
  // Shows once per visitor while WELCOME10 runs: after 12s or half a page of
  // scrolling. Closing it hides it for 7 days; signing up hides it for good.
  // The form inside uses the same Klaviyo signup handler as the other forms,
  // so a signup lands on the Klaviyo list as subscribed.
  var POP_KEY = "lf_popup_v1";
  (function signupPopup() {
    if (!promoActive()) return;
    if (/policies|contact/.test(location.pathname)) return;
    var st = null;
    try { st = JSON.parse(localStorage.getItem(POP_KEY) || "null"); } catch (e) {}
    if (st && (st.done || Date.now() - st.closed < 7 * 864e5)) return;
    var pop = document.createElement("div");
    pop.className = "lf-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-modal", "true");
    pop.setAttribute("aria-labelledby", "lf-pop-title");
    pop.hidden = true;
    pop.innerHTML =
      '<div class="lf-pop__backdrop" data-pop-close></div>' +
      '<div class="lf-pop__card">' +
        '<button class="lf-pop__x" type="button" aria-label="Close" data-pop-close>&times;</button>' +
        '<p class="lf-pop__eyebrow">Boarding list</p>' +
        '<h2 class="lf-pop__title" id="lf-pop-title">Get 10% off your first order</h2>' +
        '<p class="lf-pop__lead" data-pop-intro>Join the boarding list and we\'ll show your code right away. Offer ends in <span data-promo-left></span>.</p>' +
        '<form data-signup data-source="10% pop-up" data-popup novalidate>' +
          '<div class="field">' +
            '<label for="lf-pop-email" class="sr-only">Email address</label>' +
            '<input id="lf-pop-email" name="email" type="email" inputmode="email" placeholder="you@email.com" autocomplete="email" required />' +
            '<button class="btn btn--light" type="submit">Get my 10%</button>' +
          '</div>' +
          '<p class="signup__msg" role="status" aria-live="polite"></p>' +
        '</form>' +
        '<div class="lf-pop__done" hidden>' +
          '<p class="lf-pop__lead">You\'re on the list. Your code:</p>' +
          '<p class="lf-pop__code">WELCOME10</p>' +
          '<p class="lf-pop__small">It\'s applied automatically when you check out from this site, so there\'s nothing to copy.</p>' +
          '<button class="btn btn--light lf-pop__go" type="button" data-pop-close>Keep shopping</button>' +
        '</div>' +
        '<p class="lf-pop__small">Occasional emails about new pieces and offers. Unsubscribe anytime.</p>' +
        '<button class="lf-pop__no" type="button" data-pop-close>No thanks</button>' +
      '</div>';
    document.body.appendChild(pop);
    var shown = false, lastFocus = null;
    function save(o) { try { localStorage.setItem(POP_KEY, JSON.stringify(o)); } catch (e) {} }
    function show() {
      if (shown || document.body.classList.contains("cart-open") || !promoActive()) return;
      shown = true; lastFocus = document.activeElement;
      pop.hidden = false;
      requestAnimationFrame(function () { pop.classList.add("is-open"); });
      document.body.style.overflow = "hidden";
      window.removeEventListener("scroll", onScroll);
    }
    function hide() {
      pop.classList.remove("is-open");
      document.body.style.overflow = "";
      setTimeout(function () { pop.hidden = true; }, 300);
      if (!(st && st.done)) save({ closed: Date.now() });
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    pop.addEventListener("click", function (e) { if (e.target.closest("[data-pop-close]")) hide(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && pop.classList.contains("is-open")) hide(); });
    pop.addEventListener("lf:signed-up", function () {
      st = { done: true }; save(st);
      pop.querySelector("form").hidden = true;
      pop.querySelector(".lf-pop__no").hidden = true;
      pop.querySelector("[data-pop-intro]").hidden = true;
      pop.querySelector(".lf-pop__title").textContent = "Welcome aboard";
      pop.querySelector(".lf-pop__done").hidden = false;
      var go = pop.querySelector(".lf-pop__go"); if (go) go.focus();
    });
    function onScroll() {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      if (h > 0 && window.scrollY / h > 0.5) show();
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    setTimeout(show, 12000);
  })();

  /* ---------- Email signup → Klaviyo list (client subscriptions API) ---------- */
  // Public values only: the company ID is Klaviyo's public site key; no private key is used here.
  var KLAVIYO_COMPANY_ID = "SFxkhk";
  var KLAVIYO_LIST_ID = "XewrkR";
  document.querySelectorAll("form[data-signup]").forEach(function (form) {
    var input = form.querySelector('input[type="email"]');
    var btn = form.querySelector('button[type="submit"]');
    var msg = form.querySelector(".signup__msg");
    function say(text, ok) { if (msg) { msg.textContent = text; msg.classList.toggle("is-error", !ok); } }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = (input && input.value || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say("Please enter a valid email address.", false); if (input) input.focus(); return; }
      if (!KLAVIYO_COMPANY_ID || !KLAVIYO_LIST_ID) { say("Signup is being set up. Please try again soon.", false); return; }
      if (btn) btn.disabled = true;
      say("Joining…", true);
      fetch("https://a.klaviyo.com/client/subscriptions?company_id=" + encodeURIComponent(KLAVIYO_COMPANY_ID), {
        method: "POST",
        headers: { "Content-Type": "application/vnd.api+json", "revision": "2025-07-15" },
        body: JSON.stringify({ data: { type: "subscription", attributes: {
          custom_source: form.getAttribute("data-source") || "Website signup",
          profile: { data: { type: "profile", attributes: { email: email,
            subscriptions: { email: { marketing: { consent: "SUBSCRIBED" } } } } } }
        }, relationships: { list: { data: { type: "list", id: KLAVIYO_LIST_ID } } } } })
      }).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        say(promoActive() ? "You're on the list. Your 10% code: WELCOME10 (applied automatically at checkout)." : "You're on the boarding list. Welcome aboard!", true);
        form.reset();
        // Anyone who signs up anywhere won't see the pop-up again.
        try { localStorage.setItem(POP_KEY, JSON.stringify({ done: true })); } catch (err) {}
        if (form.hasAttribute("data-popup")) form.dispatchEvent(new CustomEvent("lf:signed-up", { bubbles: true }));
        try { if (window.fbq) fbq("track", "Lead"); } catch (err) {}
        try { if (window.gtag) gtag("event", "sign_up", { method: form.getAttribute("data-source") || "website" }); } catch (err) {}
      }).catch(function () {
        say("Something went wrong. Please try again in a moment.", false);
      }).then(function () { if (btn) btn.disabled = false; });
    });
  });

  /* ---------- Product reviews → Judge.me (public review endpoint, no private key) ---------- */
  var JUDGEME_SHOP = "ytrwtb-sy.myshopify.com";
  document.querySelectorAll("[data-review-toggle]").forEach(function (toggle) {
    var form = document.getElementById(toggle.getAttribute("aria-controls"));
    if (!form) return;
    toggle.addEventListener("click", function () {
      var open = form.hasAttribute("hidden");
      if (open) form.removeAttribute("hidden"); else form.setAttribute("hidden", "");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) { var first = form.querySelector('input[name="rating"]'); if (first) first.focus(); }
    });
  });
  document.querySelectorAll("form[data-review-form]").forEach(function (form) {
    var btn = form.querySelector('button[type="submit"]');
    var msg = form.querySelector(".review-form__msg");
    function say(text, ok) { if (msg) { msg.textContent = text; msg.classList.toggle("is-error", !ok); } }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var get = function (n) { var el = form.elements[n]; return el ? String(el.value || "").trim() : ""; };
      var rated = form.querySelector('input[name="rating"]:checked');
      var name = get("name"), email = get("email"), title = get("title"), body = get("body");
      if (!rated) { say("Please choose a star rating.", false); return; }
      if (!name) { say("Please enter your name.", false); form.elements.name.focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say("Please enter a valid email address.", false); form.elements.email.focus(); return; }
      if (body.length < 5) { say("Please write a few words about the product.", false); form.elements.body.focus(); return; }
      var data = new URLSearchParams({
        shop_domain: JUDGEME_SHOP, platform: "shopify", id: form.getAttribute("data-product-id"),
        name: name, email: email, rating: rated.value, title: title, body: body
      });
      if (btn) btn.disabled = true;
      say("Sending…", true);
      fetch("https://judge.me/api/v1/reviews", { method: "POST", body: data })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          say("Thanks for your review! It will appear once it's been checked.", true);
          form.reset();
        })
        .catch(function () { say("Something went wrong. Please try again in a moment.", false); })
        .then(function () { if (btn) btn.disabled = false; });
    });
  });

  /* ---------- Published Judge.me reviews, shown above the "Write a review" card ---------- */
  function starText(n) { n = Math.round(Number(n) || 0); return "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n); }
  function plainText(html) { return new DOMParser().parseFromString(String(html || ""), "text/html").body.textContent.trim(); }
  document.querySelectorAll("form[data-review-form]").forEach(function (form) {
    var section = form.closest(".pdp-reviews"), card = form.closest(".pdp-reviews__card");
    var pid = form.getAttribute("data-product-id");
    if (!section || !card || !pid) return;
    var list = document.createElement("div");
    list.className = "review-list";
    list.hidden = true;
    section.insertBefore(list, card);
    // Hide the whole Reviews block until there is at least one published review.
    section.hidden = true;
    var page = 1, perPage = 5, more = null;
    function load() {
      var url = "https://api.judge.me/reviews/reviews_for_widget?" + new URLSearchParams({
        url: JUDGEME_SHOP, shop_domain: JUDGEME_SHOP, platform: "shopify",
        product_id: pid, page: String(page), per_page: String(perPage)
      });
      return fetch(url).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (d) {
          var reviews = (d && d.reviews) || [];
          if (page === 1) {
            if (!d || !d.number_of_reviews || !reviews.length) return;
            section.hidden = false;
            var n = d.number_of_reviews;
            var head = document.createElement("p");
            head.className = "review-list__summary";
            head.innerHTML = '<span class="review-list__stars" aria-hidden="true"></span> <strong></strong> <span></span>';
            head.children[0].textContent = starText(d.average_rating);
            head.children[1].textContent = Number(d.average_rating).toFixed(1) + " out of 5";
            head.children[2].textContent = "· " + n + (n === 1 ? " review" : " reviews");
            list.appendChild(head);
            list.hidden = false;
          }
          reviews.forEach(function (rv) {
            var item = document.createElement("article");
            item.className = "pdp-review";
            var stars = document.createElement("p"); stars.className = "pdp-review__stars";
            stars.textContent = starText(rv.rating); stars.setAttribute("aria-label", rv.rating + " out of 5 stars");
            item.appendChild(stars);
            if (rv.title) { var t = document.createElement("h3"); t.className = "pdp-review__title"; t.textContent = rv.title; item.appendChild(t); }
            var b = document.createElement("p"); b.className = "pdp-review__body"; b.textContent = plainText(rv.body_html); item.appendChild(b);
            var meta = document.createElement("p"); meta.className = "pdp-review__meta";
            var date = rv.created_at ? new Date(rv.created_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "";
            meta.textContent = (rv.reviewer_name || "Anonymous") + (rv.verified_buyer ? " · Verified buyer" : "") + (date ? " · " + date : "");
            item.appendChild(meta);
            if (rv.reply_content) { var rp = document.createElement("p"); rp.className = "pdp-review__reply"; rp.textContent = "LongFlight: " + plainText(rv.reply_content); item.appendChild(rp); }
            list.insertBefore(item, more);
          });
          var pages = d.pagination && d.pagination.total_pages;
          if (pages && page < pages) {
            if (!more) {
              more = document.createElement("button");
              more.type = "button"; more.className = "btn btn--ghost review-list__more"; more.textContent = "Show more reviews";
              more.addEventListener("click", function () { page++; more.disabled = true; load().then(function () { if (more) more.disabled = false; }); });
              list.appendChild(more);
            }
          } else if (more) { more.remove(); more = null; }
        })
        .catch(function () { /* reviews are optional; leave the page as is */ });
    }
    load();
  });

  /* ---------- Contact form → Formspree (sends straight to the inbox) ---------- */
  var contactForm = document.querySelector(".contact form");
  if (contactForm) {
    var cStatus = contactForm.querySelector("[data-contact-status]");
    var cBtn = contactForm.querySelector('button[type="submit"]');
    var cShow = function (html, ok) {
      cStatus.innerHTML = html; cStatus.hidden = false;
      cStatus.style.fontWeight = ok ? "600" : "400";
    };
    contactForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = document.getElementById("c-email"), msg = document.getElementById("c-msg");
      if (!email.value.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) { cShow("Please enter a valid email so we can reply."); email.focus(); return; }
      if (!msg.value.trim()) { cShow("Please write a short message."); msg.focus(); return; }
      var data = new FormData(contactForm);
      var name = (data.get("name") || "").toString().trim();
      data.append("_subject", "Website enquiry" + (name ? " from " + name : ""));
      data.append("_replyto", email.value.trim());
      cBtn.disabled = true; cBtn.firstChild.nodeValue = "Sending\u2026 ";
      fetch(contactForm.action, { method: "POST", body: data, headers: { Accept: "application/json" } })
        .then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          contactForm.reset();
          cShow("Message sent. Thanks! We'll reply within one business day.", true);
          if (window.fbq) { try { window.fbq("track", "Contact"); } catch (err) {} }
        })
        .catch(function () {
          cShow('Sorry, that didn\'t go through. Please email us at <a class="link-underline" href="mailto:longflightinquiries@gmail.com">longflightinquiries@gmail.com</a>.');
        })
        .then(function () { cBtn.disabled = false; cBtn.firstChild.nodeValue = "Send "; });
    });
  }
  /* ---------- ?color=black (or grey) preselects that colour on product pages ---------- */
  (function () {
    var m = /[?&]colou?r=([a-z]+)/i.exec(window.location.search);
    if (!m) return;
    var want = m[1].toLowerCase();
    var group = document.querySelector('.sizes[aria-label="Colour"]');
    if (!group) return;
    Array.prototype.forEach.call(group.querySelectorAll("button"), function (b) {
      if (b.textContent.trim().toLowerCase() === want && b.getAttribute("aria-pressed") !== "true") b.click();
    });
  })();

  /* ---------- Arrival window note on made-to-order pages (holiday wording Nov 20 to Dec 25) ---------- */
  (function () {
    var html = '<strong>Order today, arrives about ' + mtoWindow() + '.</strong>' +
      (beforeXmas() ? ' Made to order, so it won\'t arrive before December 25. Buying a gift? It still makes a great one for the new year.' : '');
    document.querySelectorAll("[data-holiday-note]").forEach(function (el) { el.innerHTML = html; el.hidden = false; });
  })();
})();
