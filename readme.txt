=== Storefront Accessibility & Consent Checker ===
Tags: accessibility, wcag, consent mode, ecommerce
Requires at least: 6.4
Tested up to: 7.2
Requires PHP: 8.0
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Check a public page for accessibility issues and Google Consent Mode v2 signals. Copy the findings or download a local report.

== Description ==

Open Tools > Storefront Checker, select one published page and run a scan. You need the manage_options capability. The checker adds no scripts or styles to the front of your site.

* Look for missing image alternatives, unnamed links, buttons and fields, broken label or ARIA references and heading order issues.
* Estimate text contrast when the snapshot has enough color information.
* Check inline script text for Google Consent Mode v2 signals. Confirm actual consent choices and tag behavior in a live browser.
* Read suggested fixes and retest steps. Copy the report or download it as HTML or JSON.

**What a snapshot can tell you**

The checker uses the public HTML and inline styles. It blocks page scripts, external stylesheets, fonts, image downloads and embedded pages. Layout, visibility and contrast may differ from the live page. Content created by JavaScript can be missing. Signals in external scripts or a tag manager may be invisible to the scan.

Review the live checkout with a keyboard and assistive technology. Check focus, form errors and consent changes before and after each choice. A snapshot cannot certify accessibility or establish legal compliance.

All checks and exports are free. For an optional paid manual review, [compare EAA Fix Pack plans (Core €290 or Agency €590)](https://eaafixpack.com/?utm_source=wporg&utm_medium=plg). Managing multiple client stores as an agency? Review [white-label EAA remediation (€590/store or €1,500/mo retainer, EasyStaff SEPA invoice)](https://eaafixpack.com/agency-whitelabel-eaa.html?utm_source=wporg&utm_medium=plugin&angle=whitelabel_margin).

== Privacy ==

The scan runs in your browser. It requests the selected page once from your own site without login cookies or a referrer. Your server may log that request. The plugin sends no telemetry, makes no external requests during a scan and stores no settings or reports in WordPress. Uninstalling it leaves no plugin data behind. You control any copies or downloads.

No account, API key or external service is required. The optional links in the results open the publisher's site only when you follow them. They use the same fixed campaign labels for everyone and include no site address, user identifier or report.

== Installation ==

1. Upload the plugin ZIP through Plugins > Add New Plugin > Upload Plugin.
2. Activate Storefront Accessibility & Consent Checker.
3. Open Tools > Storefront Checker. Select a public page without a password and choose Scan page.

== Frequently Asked Questions ==

= Why is a page missing from the list? =

The picker includes published, publicly viewable WordPress pages without a password. Drafts, private content, products, posts and arbitrary URLs are excluded.

= Why did the scan stop? =

The public permalink must resolve to the selected page and share the dashboard's scheme, host and port. Redirects are blocked. The page must return UTF-8 HTML within 15 seconds and the HTML must fit within 2 MiB. Check the permalink while signed out.

= Can I compare reports later? =

Download a report before leaving the screen. The plugin keeps no scan history. Store exported files where only the people reviewing the page can access them.

== Changelog ==

= 1.0.0 =

* Initial release with local page checks, consent signal review and HTML and JSON exports.
