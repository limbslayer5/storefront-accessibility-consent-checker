# Storefront Accessibility & Consent Checker (WordPress & WooCommerce / Packagist)

Free WordPress and WooCommerce plugin (`eaafixpack/storefront-accessibility-consent-checker`) that checks a published storefront page for WCAG 2.2 AA / European Accessibility Act (EAA) issues and Google Consent Mode v2 signals right inside WordPress Admin (`Tools > EAA Fix Pack Checker`).

It adds zero front-end scripts, stores nothing in your WordPress database, and exports offline print-ready HTML or JSON reports locally with no telemetry.

## Browser Extensions (Firefox AMO + Chrome Web Store) & Agency White-Label Preview

If you'd rather run a 1-click check on any live storefront without installing a plugin, or share an unbranded sample straight with an agency client, everything's live here:

- **Firefox Add-ons (AMO v1.0.0, LIVE):** [Storefront Accessibility & Consent Audit](https://addons.mozilla.org/en-US/firefox/addon/storefront-accessibility-audit/). Runs 100% locally with HTML/JSON export and zero data sent.
- **Chrome Web Store (v1.0.0, LIVE):** [Storefront Accessibility & Consent Audit](https://chromewebstore.google.com/detail/storefront-accessibility/cpdkojcafnmibliebhbfcjlcaolegonm). Works across Chrome and Chromium browsers with zero external requests.
- **GDPR & Consent Mode v2 Fix-Pack:** [eaafixpack.com/gdpr/](https://eaafixpack.com/gdpr/) for real-browser pre-consent tracking and CMP cleanup (`€490` per store or `€1,500/mo` agency retainer), plus the [GDPR Sample Evidence Card](https://eaafixpack.com/gdpr/sample-teaser.html) and [Unbranded GDPR Client Preview](https://eaafixpack.com/gdpr/agency-preview.html).
- **Agency White-Label Preview (zero-price, client-safe):** [eaafixpack.com/agency-preview.html](https://eaafixpack.com/agency-preview.html) is a zero-price unbranded preview paired with the [Agency Partner Page & Margin Calculator](https://eaafixpack.com/agency-whitelabel-eaa.html) (`€590/store` White-Label or `€1,500/mo` retainer with EasyStaff SEPA/ACH B2B invoices).
- **Public Sample Evidence Card:** [eaafixpack.com/sample-teaser.html](https://eaafixpack.com/sample-teaser.html) lets you review exact selectors alongside merge-ready patches and manual keyboard retest steps before ordering.
- **CI / GitHub Action & npm:** [npm (`eaa-wcag-action`)](https://www.npmjs.com/package/eaa-wcag-action) · [JSR (`@eaafixpack/eaa-wcag-action`)](https://jsr.io/@eaafixpack/eaa-wcag-action) · [Docker Hub (`eaafixpack/eaa-wcag-action`)](https://hub.docker.com/r/eaafixpack/eaa-wcag-action).

## What it checks

- Missing image `alt` attributes, unnamed buttons, links, and form fields, broken `<label>` or ARIA references, and skipped heading levels.
- Estimated text contrast where inline color rules give enough context.
- Inline script declarations for Google Consent Mode v2 (`gtag('consent', 'default', ...)`, `ad_user_data`, `ad_personalization`, `analytics_storage`, `ad_storage`).
- Concrete code-fix suggestions plus manual keyboard and screen-reader retest steps.

## Install in WordPress

```sh
composer require eaafixpack/storefront-accessibility-consent-checker
```

Or upload the release ZIP via **Plugins > Add New Plugin > Upload Plugin**, activate it, and open **Tools > EAA Fix Pack Checker** to scan any published page.

## Need production patches in 48 hours?

All plugin checks and exports stay free. If your team would rather ship merge-ready theme patches without granting admin access:

- **Core Storefront Fix Pack (`€290`):** real-browser WCAG 2.2 AA & EN 301 549 V4.1.1 audit + merge-ready `.patch` files for 5 core templates + EAA Annex V statement in 48 hours ([eaafixpack.com/#pricing](https://eaafixpack.com/#pricing)). Every `€290` Core audit applies as **100% credit** toward Agency White-Label upgrades within 14 days.
- **GDPR Consent Fix-Pack (`€490`):** pre-consent cookie & Consent Mode v2 patch pack ([eaafixpack.com/gdpr/](https://eaafixpack.com/gdpr/)).
- **Agency White-Label (`€590/store` or `€1,500/mo` retainer):** unbranded HTML/PDF reports and patches under your agency brand, paid by Lava.top card/Apple Pay or EasyStaff EU/UK/US SEPA/ACH B2B invoice ([eaafixpack.com/agency-whitelabel-eaa.html](https://eaafixpack.com/agency-whitelabel-eaa.html)).

All project work and questions are handled asynchronously by email (`alexey@eaafixpack.com`).

## Privacy & Local Build

Scans run in your browser against your own published page without login cookies or external requests, and uninstall leaves zero plugin data behind. Build and test commands are documented in [BUILD.md](./BUILD.md).

## License

GPLv2 or later.
