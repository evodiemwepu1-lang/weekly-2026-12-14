const test = require('node:test');
const assert = require('node:assert/strict');
const LT = require('../src/lead-tracking.js');

test('parseParams keeps only tracking params, lowercased', () => {
  assert.deepEqual(LT.parseParams('?utm_source=Newsletter&utm_medium=Email&foo=bar'), { utm_source: 'newsletter', utm_medium: 'email' });
  assert.deepEqual(LT.parseParams(''), {});
});

test('leadSource labels common visit types', () => {
  assert.equal(LT.leadSource({ src: 'table-card' }), 'qr:table-card');
  assert.equal(LT.leadSource({ utm_medium: 'qr', utm_campaign: 'spring-catalogue' }), 'qr:spring-catalogue');
  assert.equal(LT.leadSource({ gclid: 'x' }), 'paid:google');
  assert.equal(LT.leadSource({ fbclid: 'x' }), 'social:meta');
  assert.equal(LT.leadSource({ utm_source: 'newsletter', utm_medium: 'email' }), 'email:newsletter');
  assert.equal(LT.leadSource({}, 'https://www.google.com/search?q=x', 'shop.example'), 'organic:google');
  assert.equal(LT.leadSource({}, 'https://blog.example.org/post', 'shop.example'), 'referral:blog.example.org');
  assert.equal(LT.leadSource({}, 'https://shop.example/page', 'shop.example'), 'direct');
  assert.equal(LT.leadSource({}, 'not a url'), 'direct');
});

test('mergeAttribution keeps first touch and updates last touch', () => {
  const a = LT.mergeAttribution(null, { src: 'table-card' }, '', 'shop.example', 't1');
  assert.equal(a.first.source, 'qr:table-card');
  const b = LT.mergeAttribution(a, {}, '', 'shop.example', 't2');
  assert.equal(b, a, 'a plain direct visit changes nothing');
  const c = LT.mergeAttribution(b, { utm_source: 'newsletter', utm_medium: 'email', utm_campaign: 'holiday' }, '', 'shop.example', 't3');
  assert.equal(c.first.source, 'qr:table-card');
  assert.equal(c.last.source, 'email:newsletter');
  assert.equal(c.last.campaign, 'holiday');
});

test('appendTag adds one lead-source tag and replaces an old one', () => {
  assert.equal(LT.appendTag('newsletter', 'lead-source:qr:a'), 'newsletter, lead-source:qr:a');
  assert.equal(LT.appendTag('newsletter, lead-source:qr:a', 'lead-source:email:b'), 'newsletter, lead-source:email:b');
  assert.equal(LT.appendTag('', 'lead-source:direct'), 'lead-source:direct');
});

// Tiny stand-in for a DOM form, enough for applyToForm.
function fakeForm(inputs) {
  const list = inputs.slice();
  return {
    id: 'signup',
    list,
    getAttribute: () => null,
    querySelector(sel) { const name = sel.match(/name="([^"]+)"/)[1]; return list.find((i) => i.name === name) || null; },
    appendChild(el) { list.push(el); }
  };
}
const fakeDoc = { createElement: () => ({}) };

test('applyToForm writes hidden fields and Shopify tags', () => {
  const attr = LT.mergeAttribution(null, { utm_source: 'qr', utm_medium: 'qr', utm_campaign: 'spring-catalogue' }, '', '', 't');
  const form = fakeForm([{ name: 'contact[tags]', value: 'newsletter' }]);
  LT.applyToForm(form, attr, { shopifyTags: true }, fakeDoc);
  const get = (n) => form.list.find((i) => i.name === n).value;
  assert.equal(get('lead_source'), 'qr:spring-catalogue');
  assert.equal(get('first_source'), 'qr:spring-catalogue');
  assert.equal(get('lead_campaign'), 'spring-catalogue');
  assert.equal(get('contact[tags]'), 'newsletter, lead-source:qr:spring-catalogue');
  LT.applyToForm(form, attr, { shopifyTags: true }, fakeDoc);
  assert.equal(form.list.length, 4, 'running twice does not duplicate fields');
});

test('buildEvent gives GA4 a generate_lead payload', () => {
  const attr = LT.mergeAttribution(null, { src: 'flyer' }, '', '', 't');
  assert.deepEqual(LT.buildEvent(attr, fakeForm([]), 'generate_lead'), {
    event: 'generate_lead', form_id: 'signup', lead_source: 'qr:flyer', first_source: 'qr:flyer', lead_campaign: ''
  });
});
