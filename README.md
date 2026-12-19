# Storefront Accessibility & Consent Checker

Free WordPress plugin that inspects a published storefront page for WCAG 2.2 AA / European Accessibility Act (EAA) issues and Google Consent Mode v2 signals inside `Tools > Storefront Checker`.

It adds zero front-end scripts and exports clean HTML or JSON reports locally with no telemetry.

> **Want a 1-click browser check on any live storefront or checkout?** Install the free [Storefront Accessibility & Consent Audit Chrome Extension](https://chromewebstore.google.com/detail/storefront-accessibility/cpdkojcafnmibliebhbfcjlcaolegonm) — runs 100% locally in Chrome with zero data sent.

## What it checks

- Missing image `alt` attributes, unnamed buttons/links/inputs, broken `label` or ARIA references, and heading hierarchy gaps.
- Estimated text contrast where inline color styles provide enough context.
- Inline script signals for Google Consent Mode v2 (`gtag('consent', 'default', ...)`, `ad_user_data`, `ad_personalization`, `analytics_storage`, `ad_storage`).
- Suggested code fixes plus manual keyboard and screen-reader retest steps.

## Install in WordPress

1. Download the plugin ZIP or install via Composer (`eaafixpack/storefront-accessibility-consent-checker`).
2. Activate in WordPress Admin (`Plugins > Add New > Upload Plugin`).
3. Open `Tools > Storefront Checker`, pick a published page, and run a scan.

## Need production patches in 48 hours?

All checks and exports stay free. If your team wants merge-ready code fixes without handing over admin credentials:

- **Core Storefront Fix Pack (€290):** WCAG 2.2 AA / EAA code patches for 5 core templates plus an Annex V statement, 48h delivery. [Compare plans at eaafixpack.com](https://eaafixpack.com/?utm_source=github&utm_medium=plg).
- **Consent Fix-Pack (GDPR & Consent Mode v2):** Pre-consent tracking cleanup and tag wiring fixes at [eaafixpack.com/gdpr/](https://eaafixpack.com/gdpr/?utm_source=github&utm_medium=plg).
- **Agency White-Label (€590/store or €1,500/mo retainer):** Unbranded reports and patches for EU/UK ecommerce agencies with SEPA/ACH invoices via EasyStaff ([Agency Partner Page](https://eaafixpack.com/agency-whitelabel-eaa.html?utm_source=github&utm_medium=plg&angle=whitelabel_margin)).

## Privacy

Scans run in your browser against your own published page without login cookies. The plugin makes zero external API calls and stores nothing in your WordPress database.
