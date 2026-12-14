/*!
 * Lead Tracking Kit
 * Captures where a visitor came from (UTM tags, QR codes, ad click IDs, referrers),
 * keeps first and last touch, writes it into lead forms as hidden fields and sends
 * a GA4 "generate_lead" event when the form is submitted.
 * Works on Shopify themes, Squarespace sites and plain HTML. No dependencies.
 * MIT License.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LeadTracking = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'src', 'gclid', 'fbclid'];
  var DEFAULTS = {
    storageKey: 'lt_attribution',
    formSelector: 'form[data-lead-form]',
    eventName: 'generate_lead',
    shopifyTags: true,
    sendGtag: false,
    debug: false
  };

  // Read the tracking params we care about from a query string.
  function parseParams(search) {
    var out = {};
    var q = new URLSearchParams(search || '');
    PARAMS.forEach(function (k) {
      var v = q.get(k);
      if (v && v.trim()) out[k] = v.trim().toLowerCase().slice(0, 100);
    });
    return out;
  }

  // Turn params + referrer into one readable label, e.g. "qr:table-card" or "email:newsletter".
  function leadSource(p, referrer, ownHost) {
    p = p || {};
    if (p.src) return 'qr:' + p.src;
    if (p.utm_medium === 'qr' || p.utm_source === 'qr') return 'qr:' + (p.utm_campaign || p.utm_content || 'unknown');
    if (p.gclid) return 'paid:google';
    if (p.fbclid) return 'social:meta';
    if (p.utm_source) return (p.utm_medium || 'referral') + ':' + p.utm_source;
    if (referrer) {
      try {
        var host = new URL(referrer).hostname.replace(/^www\./, '');
        var own = (ownHost || '').replace(/^www\./, '');
        if (host && host !== own) {
          if (/(^|\.)(google|bing|duckduckgo|yahoo)\./.test(host)) return 'organic:' + host.split('.').slice(-2, -1)[0];
          return 'referral:' + host;
        }
      } catch (e) { /* bad referrer, ignore */ }
    }
    return 'direct';
  }

  // Keep the first touch forever, update the last touch only when a new tagged visit arrives.
  function mergeAttribution(stored, params, referrer, ownHost, now) {
    var source = leadSource(params, referrer, ownHost);
    var isNew = Object.keys(params).length > 0 || source !== 'direct';
    var touch = { source: source, campaign: params.utm_campaign || '', params: params, at: now };
    if (!stored || !stored.first) return { first: touch, last: touch };
    if (!isNew) return stored;
    return { first: stored.first, last: touch };
  }

  // Add "lead-source:..." to Shopify's contact[tags] so it lands on the customer record.
  function appendTag(existing, tag) {
    var tags = (existing || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean);
    tags = tags.filter(function (t) { return t.indexOf('lead-source:') !== 0; });
    tags.push(tag);
    return tags.join(', ');
  }

  // Fields we write into every lead form.
  function hiddenFields(attr) {
    return {
      lead_source: attr.last.source,
      first_source: attr.first.source,
      lead_campaign: attr.last.campaign || attr.first.campaign || ''
    };
  }

  function buildEvent(attr, form, eventName) {
    return {
      event: eventName,
      form_id: form.id || form.getAttribute('name') || 'lead-form',
      lead_source: attr.last.source,
      first_source: attr.first.source,
      lead_campaign: attr.last.campaign || attr.first.campaign || ''
    };
  }

  function setField(form, name, value, doc) {
    var input = form.querySelector('input[name="' + name + '"]');
    if (!input) {
      input = doc.createElement('input');
      input.type = 'hidden';
      input.name = name;
      form.appendChild(input);
    }
    input.value = value;
  }

  function applyToForm(form, attr, opts, doc) {
    var fields = hiddenFields(attr);
    Object.keys(fields).forEach(function (k) { setField(form, k, fields[k], doc); });
    if (opts.shopifyTags) {
      var tags = form.querySelector('input[name="contact[tags]"]');
      if (tags) tags.value = appendTag(tags.value, 'lead-source:' + attr.last.source);
    }
  }

  function readStore(storage, key) {
    try { return JSON.parse(storage.getItem(key)); } catch (e) { return null; }
  }

  function init(userOpts) {
    var opts = {};
    Object.keys(DEFAULTS).forEach(function (k) { opts[k] = DEFAULTS[k]; });
    Object.keys(userOpts || {}).forEach(function (k) { opts[k] = userOpts[k]; });

    var w = window, doc = document, storage;
    try { storage = w.localStorage; storage.setItem('lt_test', '1'); storage.removeItem('lt_test'); }
    catch (e) { storage = { getItem: function () { return null; }, setItem: function () {} }; }

    var attr = mergeAttribution(
      readStore(storage, opts.storageKey),
      parseParams(w.location.search),
      doc.referrer,
      w.location.hostname,
      new Date().toISOString()
    );
    try { storage.setItem(opts.storageKey, JSON.stringify(attr)); } catch (e) {}

    w.dataLayer = w.dataLayer || [];
    var lastSent = new WeakMap();

    function matches(el) { return el && el.matches && el.matches(opts.formSelector); }

    // Fill forms already on the page (and ones added later, e.g. popups).
    function fillAll() {
      Array.prototype.forEach.call(doc.querySelectorAll(opts.formSelector), function (f) { applyToForm(f, attr, opts, doc); });
    }
    fillAll();
    if (w.MutationObserver) new MutationObserver(fillAll).observe(doc.documentElement, { childList: true, subtree: true });

    // Capture phase so it still runs when a theme or Squarespace stops the event later.
    doc.addEventListener('submit', function (e) {
      var form = e.target;
      if (!matches(form)) return;
      applyToForm(form, attr, opts, doc);
      var t = Date.now();
      if (lastSent.get(form) && t - lastSent.get(form) < 3000) return; // ignore double clicks
      lastSent.set(form, t);
      var evt = buildEvent(attr, form, opts.eventName);
      w.dataLayer.push(evt);
      if (opts.sendGtag && typeof w.gtag === 'function') {
        w.gtag('event', opts.eventName, { form_id: evt.form_id, lead_source: evt.lead_source, first_source: evt.first_source, lead_campaign: evt.lead_campaign });
      }
      if (opts.debug && w.console) w.console.info('[LeadTracking]', evt);
    }, true);

    return { attribution: attr, options: opts };
  }

  return {
    init: init,
    parseParams: parseParams,
    leadSource: leadSource,
    mergeAttribution: mergeAttribution,
    appendTag: appendTag,
    hiddenFields: hiddenFields,
    buildEvent: buildEvent,
    applyToForm: applyToForm
  };
});
