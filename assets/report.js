/* SPDX-License-Identifier: GPL-2.0-or-later */
/* global StorefrontReport */
var StorefrontReport = (() => {
    'use strict';
    const signals = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
    const statuses = { issue: 'Issue', manual_review: 'Review', unknown: 'Unknown', passed: 'Passed' };
    const fields = ['rule_id', 'status', 'severity', 'locator', 'evidence', 'recommended_fix', 'retest'];
    const only = (item, allowed) => !!item && typeof item === 'object' &&
        Object.keys(item).length === allowed.length && allowed.every(key => Object.hasOwn(item, key));
    const validValues = values => only(values, signals) && signals.every(key => ['denied', 'granted', 'unknown'].includes(values[key]));
    const count = value => Number.isSafeInteger(value) && value >= 0;

    function validate(report) {
        const c = report?.consent;
        if (!only(report, ['version', 'mode', 'scanned', 'contrast', 'consent', 'findings']) ||
            !only(report.contrast, ['tested', 'skipped']) || !only(c, ['source', 'events', 'order', 'afterUpdate', 'partial']) ||
            report.version !== 1 || !['snapshot', 'live'].includes(report.mode) ||
            !count(report.scanned) || !report.scanned || !count(report.contrast?.tested) || !count(report.contrast?.skipped) ||
            !Array.isArray(report.findings) || !report.findings.length || report.findings.length > 180 ||
            !report.findings.every(f => only(f, fields) && fields.every(key => typeof f[key] === 'string' && f[key].trim()) &&
                Object.hasOwn(statuses, f.status) && ['high', 'medium', 'low'].includes(f.severity)) ||
            !['inline', 'dataLayer', 'unknown'].includes(c?.source) || !['unknown', 'default-first', 'update-first'].includes(c.order) ||
            typeof c.partial !== 'boolean' || !validValues(c.afterUpdate) || !Array.isArray(c.events) || c.events.length > 40 ||
            !c.events.every(e => only(e, ['phase', 'regional', 'values']) && ['default', 'update'].includes(e.phase) &&
                typeof e.regional === 'boolean' && validValues(e.values))) {
            throw new Error('Incomplete scan results.');
        }
    }

    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function signalList(values) {
        const list = element('dl', undefined, 'sf-signals');
        for (const key of signals) {
            list.append(element('dt', key), element('dd', values[key]));
        }
        return list;
    }

    function consentPanel(consent) {
        const panel = element('section', undefined, 'sf-block');
        const source = {
            inline: 'Only inline declarations were found. They may never have run.',
            dataLayer: 'These commands were visible in the retained dataLayer queue.',
            unknown: 'No readable commands were found. The site may use another queue or load consent logic later.'
        };
        panel.append(element('h3', 'Consent Mode v2'), element('p', source[consent.source]),
            element('p', 'Observed order: ' + consent.order + '.'));
        if (consent.partial) panel.append(element('p', 'Some entries were unavailable or exceeded the inspection limits.'));
        if (consent.events.some(event => event.regional)) {
            panel.append(element('p', 'Regional rules were found. A visitor’s region cannot be inferred from these commands.'));
        }
        panel.append(element('h4', 'State after the last visible update'), signalList(consent.afterUpdate));
        if (consent.events.length) {
            const history = element('details');
            history.append(element('summary', (consent.source === 'inline' ? 'Declarations' : 'Queue entries') + ' (' + consent.events.length + ')'));
            consent.events.forEach((event, index) => {
                history.append(element('h4', (index + 1) + '. ' + event.phase + (event.regional ? ' · regional' : '')),
                    signalList(event.values));
            });
            panel.append(history);
        }
        return panel;
    }

    function findingCard(finding, open) {
        const card = element('details', undefined, 'sf-item sf-' + finding.status);
        card.open = open;
        const title = element('summary', statuses[finding.status] + ' · ' + finding.severity + ' priority');
        title.append(element('span', finding.rule_id));
        card.append(title, element('code', finding.locator), element('p', finding.evidence),
            element('h4', 'How to fix or check'), element('p', finding.recommended_fix),
            element('h4', 'Retest'), element('p', finding.retest));
        return card;
    }

    function render(report, offline) {
        const root = element('div', undefined, 'sf-report');
        const header = element('header', undefined, 'sf-summary');
        const issues = report.findings.filter(f => f.status === 'issue');
        const reviews = report.findings.filter(f => f.status !== 'issue');
        const stats = element('dl', undefined, 'sf-stats');
        for (const [label, value] of [['Elements', report.scanned], ['Issues', issues.length], ['To review', reviews.length]]) {
            const item = element('div');
            item.append(element('dt', label), element('dd', String(value)));
            stats.append(item);
        }
        header.append(element('h2', report.mode === 'snapshot' ? 'Public page snapshot' : 'Current tab snapshot'), stats,
            element('p', 'Selected WCAG 2.2 AA checks and consent signals. A manual review is still needed to assess compliance.'));
        const start = element('section', undefined, 'sf-start');
        const steps = element('ol');
        steps.append(element('li', 'Start with high-priority issues. Use the locator to find each element.'),
            element('li', 'Check consent choices and complete the checkout tests on the live page.'),
            element('li', 'Repeat the scan after each fix and compare the results.'));
        start.append(element('h3', 'Start here'), steps);
        root.append(header, start);
        const section = element('section', undefined, 'sf-block');
        section.append(element('h3', 'Accessibility findings'),
            element('p', 'Contrast samples measured: ' + report.contrast.tested + '. Unmeasured: ' + report.contrast.skipped + '.'));
        if (!issues.length) section.append(element('p', 'No issues detected by these automated checks. See the review list for gaps.'));
        issues.forEach((f, index) => section.append(findingCard(f, offline || !index)));
        const manual = element('section', undefined, 'sf-block');
        manual.append(element('h3', 'Manual checks and limits'));
        reviews.forEach(f => manual.append(findingCard(f, offline)));
        root.append(section, consentPanel(report.consent), manual,
            element('p', 'Scope: the main document only. Frames and shadow trees are excluded. Locators describe this snapshot and can change when the page updates.', 'sf-note'));
        return root;
    }

    function plainText(report) {
        const rows = ['Storefront audit · ' + report.mode + ' · ' + report.scanned + ' elements',
            'Selected checks only. Confirm all findings on the live page.',
            'Consent signals: ' + report.consent.source + '. Order: ' + report.consent.order + '.'];
        const format = values => signals.map(key => key + '=' + values[key]).join(', ');
        for (const event of report.consent.events) {
            rows.push(event.phase + (event.regional ? ' (regional)' : '') + ': ' + format(event.values));
        }
        rows.push('After update: ' + format(report.consent.afterUpdate));
        for (const f of report.findings) {
            rows.push('', [statuses[f.status], f.severity, f.rule_id].join(' · '), f.locator, f.evidence,
                'Next step: ' + f.recommended_fix, 'Retest: ' + f.retest);
        }
        return rows.join('\n');
    }

    // Only the two local controls below run in the standalone file. Page content
    // is serialized by the DOM as text nodes, never interpolated into script.
    const actions = [
        "function expandReport() { for (const item of document.querySelectorAll('details')) item.open = true; }",
        "document.querySelector('[data-print-report]').onclick = () => { expandReport(); window.print(); };",
        "document.querySelector('[data-copy-target]').onclick = async () => {",
        "  expandReport();",
        "  const report = document.querySelector('main');",
        "  const status = document.querySelector('[role=status]');",
        "  try { await navigator.clipboard.writeText(report.innerText); status.textContent = 'Copied.'; }",
        "  catch { getSelection().selectAllChildren(report); status.textContent = 'Report selected. Press Ctrl+C or Command+C.'; }",
        "};"
    ].join('\n');

    const paper = [
        'body{font:16px/1.55 system-ui,sans-serif;color:#14243a;margin:24px auto;max-width:820px;padding:0 16px;overflow-wrap:anywhere}',
        'button{background:#154f56;color:white;border:0;border-radius:6px;padding:10px 14px;font:inherit;cursor:pointer;margin:0 6px 12px 0}',
        'button:focus-visible,summary:focus-visible{outline:3px solid #985100;outline-offset:3px}',
        'header{padding:20px;border-radius:14px;background:#102840;color:white}header h2,h3,h4,p,dd{margin:0 0 8px}',
        '.sf-stats{display:flex;gap:8px}.sf-stats div{flex:1;padding:8px;border:1px solid #72cdb8;border-radius:8px}',
        '.sf-stats dd{font-size:1.55em;font-weight:700}.sf-signals{display:grid;grid-template-columns:2fr 1fr}.sf-signals dd{font-weight:bold}',
        'section{margin:20px 0}details{margin:10px 0;border:1px solid #b5c3d1;border-radius:8px;padding:12px}',
        'summary{font-weight:700;cursor:pointer}summary span,code{display:block;color:#154f56;margin:5px 0}code{font-size:14px}',
        '.sf-issue{border-left:5px solid #b14722}h1{font-size:1.55rem}.sf-note{color:#40526a}',
        '@page{size:A4;margin:16mm}@media print{body{font-size:10pt;margin:0;padding:0}nav{display:none}header{color:black;background:white;border:1px solid #64748b}details,.sf-signals{break-inside:avoid}h2,h3,h4{break-after:avoid}}'
    ].join('\n');

    function html(report) {
        const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
        const body = render(report, true);
        for (const details of body.querySelectorAll('details')) details.open = true;
        return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
            '<meta name="viewport" content="width=device-width, initial-scale=1">' +
            '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; base-uri \'none\'; form-action \'none\'; style-src \'nonce-' +
            nonce + '\'; script-src \'nonce-' + nonce + '\'">' +
            '<title>Storefront audit</title><style nonce="' + nonce + '">' + paper + '</style></head><body>' +
            '<nav aria-label="Report actions"><button data-print-report>Print or save PDF</button>' +
            '<button data-copy-target>Copy report</button><span role="status"></span></nav>' +
            '<main><h1>Storefront audit</h1>' + body.outerHTML + '</main>' +
            '<script nonce="' + nonce + '">' + actions + '</script></body></html>';
    }

    function download(file, content, type) {
        const url = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }));
        const link = element('a');
        try {
            link.href = url;
            link.download = file;
            document.body.append(link);
            link.click();
        } finally {
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
        }
    }

    function mount(root, report) {
        root.replaceChildren();
        validate(report);
        const body = render(report, false);
        const toolbar = element('div', undefined, 'sf-actions');
        const status = element('p', undefined, 'sf-feedback');
        status.setAttribute('role', 'status');
        const text = plainText(report);
        const fallback = element('textarea');
        fallback.hidden = true;
        fallback.readOnly = true;
        fallback.setAttribute('aria-label', 'Report text for manual copying');
        for (const action of ['HTML', 'JSON', 'Copy']) {
            const button = element('button', action === 'Copy' ? 'Copy report' : 'Save ' + action);
            button.type = 'button';
            button.addEventListener('click', async () => {
                status.textContent = '';
                fallback.hidden = true;
                try {
                    if (action === 'Copy') {
                        await navigator.clipboard.writeText(text);
                        status.textContent = 'Report copied.';
                    } else {
                        if (action === 'HTML') download('storefront-audit.html', html(report), 'text/html');
                        else download('storefront-audit.json', JSON.stringify(report, null, 2), 'application/json');
                        status.textContent = 'Download requested. Check your browser’s downloads.';
                    }
                } catch {
                    fallback.value = action === 'JSON' ? JSON.stringify(report, null, 2) : text;
                    fallback.hidden = false;
                    fallback.focus();
                    fallback.select();
                    status.textContent = 'Automatic export was unavailable. Copy the selected text with Ctrl+C or Command+C.';
                }
            });
            toolbar.append(button);
        }
        body.firstElementChild.after(toolbar, status, fallback);
        root.append(body);
    }

    return Object.freeze({ mount });
})();
