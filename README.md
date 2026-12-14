# Lead Tracking Kit

Know where every sign-up came from.

A small script for Shopify and Squarespace sites. It works out where a visitor came from (a QR code, an email, an ad, a social post, a search engine), remembers it, and attaches it to every lead form. When the form is sent, GA4 gets a `generate_lead` event with the source, so you can see which QR code, campaign or channel actually brings in leads.

![Demo](docs/demo.png)

## Why I built it

Printed QR codes, menus, flyers and email campaigns often all point at the same sign-up page. Without tagging, every one of those leads shows up in GA4 as "direct", and nobody can tell which piece of print or which campaign is working. This kit fixes that with one script and no app.

## What it does

- Reads UTM tags, a short `?src=` QR tag, Google and Meta click IDs, and the referrer
- Turns them into one readable label, like `qr:table-card`, `email:newsletter` or `organic:google`
- Keeps the **first touch** (how they found you) and the **last touch** (what brought them back)
- Adds hidden fields `lead_source`, `first_source` and `lead_campaign` to lead forms
- On Shopify, adds a `lead-source:...` tag to `contact[tags]`, so the source shows on the customer record and can be used in segments and Shopify Flow
- Pushes `generate_lead` to the dataLayer (Google Tag Manager), or straight to gtag.js
- Ignores double clicks, works with forms added after load (pop-ups, Squarespace form blocks)
- No dependencies, about 4 KB unminified

## Try the demo

Open `demo/index.html` in a browser. Click a visit type, then submit the form. You'll see the hidden fields and the event GA4 would receive. The demo brand is made up.

## Install on Shopify

1. Upload `src/lead-tracking.js` to your theme's **Assets** as `lead-tracking.js`.
2. Copy `shopify/snippets/lead-tracking.liquid` into **Snippets**.
3. In `layout/theme.liquid`, add `{% render 'lead-tracking' %}` just before `</body>`.
4. Add `data-lead-form` to any extra forms you want tracked. Newsletter and contact forms in Dawn-based themes are picked up already.

## Install on Squarespace

1. Upload `lead-tracking.js` somewhere you can link to it.
2. Paste `squarespace/code-injection.html` into **Settings > Advanced > Code Injection > Footer** and fix the script URL.
3. In each form block, add hidden fields named `lead_source`, `first_source` and `lead_campaign`. Squarespace only saves hidden fields that exist in the form builder.

## Set up GA4

**With Google Tag Manager**

1. Create Data Layer Variables for `lead_source`, `first_source`, `lead_campaign` and `form_id`.
2. Create a Custom Event trigger for `generate_lead`.
3. Create a GA4 Event tag named `generate_lead` that sends those four parameters, fired by that trigger.

**In GA4**

1. Admin > Custom definitions: add event-scoped dimensions for `lead_source`, `first_source` and `lead_campaign`.
2. Admin > Events: mark `generate_lead` as a key event.
3. Explore > Free form: rows = `lead_source`, values = key events. That's your "which QR code works" report.

## Tagging QR codes

Keep QR links short so the code stays easy to scan:

| Where it's printed | Link |
| --- | --- |
| Table card | `https://shop.example/pages/join?src=table-card` |
| Printed guide | `https://shop.example/pages/join?src=spring-catalogue` |
| Receipt | `https://shop.example/pages/join?src=receipt` |

Use full UTM tags for email and social, where link length doesn't matter.

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `formSelector` | `form[data-lead-form]` | Which forms to track |
| `eventName` | `generate_lead` | Event name sent to GA4 |
| `shopifyTags` | `true` | Add the source to `contact[tags]` |
| `sendGtag` | `false` | Also call `gtag('event', ...)` directly |
| `storageKey` | `lt_attribution` | localStorage key |
| `debug` | `false` | Log each event to the console |

## Privacy

The script stores only the source labels and campaign tags in the visitor's browser. It doesn't read or store what people type into the form. If your site needs consent before analytics storage, load the script after consent is given.

## Tests

```
npm test
```

Uses Node's built-in test runner (Node 18+), no installs needed.

## License

MIT
