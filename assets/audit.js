/* SPDX-License-Identifier: GPL-2.0-or-later
 * The same classic script runs in the isolated Firefox world and the WP admin.
 * Only fixed vocabulary, counts and structural locators leave this function.
 */
function scanStorefront(doc, view, layer) {
    'use strict';
    if (!doc || !doc.documentElement || !doc.body || !view || typeof view.getComputedStyle !== 'function') {
        throw new Error('The page is not ready to inspect.');
    }

    const snapshot = layer === null;
    const findings = [];
    const contrast = { tested: 0, skipped: 0 };
    const elements = doc.getElementsByTagName('*');
    const count = Math.min(elements.length, 12000);
    const ids = new Map();
    const labels = new Map();
    const states = new WeakMap();
    const scripts = [];
    let omitted = 0;
    let frames = 0;
    let components = 0;
    let lastHeading = 0;

    const attr = (node, key) => (node.getAttribute(key) || '').trim();
    const tokens = value => value ? value.split(/\s+/, 64) : [];
    const tag = node => node.localName;
    const has = (node, name) => node.hasAttribute(name);

    function locate(node) {
        const index = states.get(node)?.index;
        const path = [];
        while (node && node !== doc.documentElement) {
            const state = states.get(node);
            if (!state || path.length === 24) {
                return 'DOM element ' + index + ' (deep subtree)';
            }
            // Never copy an id, a class, a custom element name or a text snippet.
            const name = /^(main|section|nav|header|footer|article|div|span|form|label|select|textarea|input|img|a|button|p|body|h[1-6])$/.test(tag(node)) ? tag(node) : '';
            path.unshift(name + ':nth-child(' + state.position + ')');
            node = node.parentElement;
        }
        return ['html', ...path].join(' > ');
    }

    function add(rule_id, status, severity, node, evidence, recommended_fix, retest) {
        if (findings.length >= 150 && node) {
            omitted++;
            return;
        }
        findings.push({ rule_id, status, severity, locator: node ? locate(node) : 'Page', evidence, recommended_fix, retest });
    }

    // Text is only tested for presence. Never read field values or editable text.
    function hasText(node, includeHidden, budget = { left: 128 }, depth = 0) {
        if (!node || depth > 24 || --budget.left < 0) return false;
        if (node.nodeType === 3) return /\S/.test(node.nodeValue || '');
        if (node.nodeType !== 1 || /^(script|style|template|noscript|textarea|input|select)$/.test(tag(node))) return false;
        if (!includeHidden && (states.get(node)?.hidden || states.get(node)?.ariaHidden)) return false;
        if (has(node, 'contenteditable')) return false;
        if (tag(node) === 'img' && !/^(none|presentation)$/.test(attr(node, 'role')) && attr(node, 'alt')) return true;
        if (attr(node, 'aria-label')) return true;
        for (const child of node.childNodes) {
            if (budget.left < 0) break;
            if (hasText(child, includeHidden, budget, depth + 1)) return true;
        }
        return false;
    }

    function named(node, nativeField) {
        const refs = tokens(attr(node, 'aria-labelledby'));
        if (refs.some(key => ids.has(key) && ids.get(key) !== node && hasText(ids.get(key), true))) return true;
        if (attr(node, 'aria-label') || attr(node, 'title')) return true;
        if (nativeField || tag(node) === 'button') {
            const labelSet = labels.get(attr(node, 'id'));
            if (labelSet && ids.get(attr(node, 'id')) === node && labelSet.some(label => hasText(label, false))) return true;
            const wrapper = node.closest('label');
            if (wrapper && !has(wrapper, 'for') && hasText(wrapper, false)) return true;
        }
        return !nativeField && hasText(node, false);
    }

    function rgb(value) {
        const match = /^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([01](?:\.\d+)?))?\s*\)$/.exec(value);
        if (!match) return null;
        if (match[4] !== undefined && Number(match[4]) === 0) return 'clear';
        if (match[4] !== undefined && Number(match[4]) !== 1) return null;
        const [r, g, b] = match.slice(1, 4).map(n => {
            const c = Number(n) / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    function checkText(node, state, style) {
        if (/^(textarea|select|option|script|style|noscript|template|title)$/.test(tag(node)) || state.editable) return;
        let direct = false;
        for (const child of node.childNodes) {
            if (child.nodeType === 3 && /\S/.test(child.nodeValue || '')) {
                direct = true;
                break;
            }
        }
        if (!direct) return;
        const fg = rgb(style.color);
        const bg = state.background;
        const size = parseFloat(style.fontSize);
        if (typeof fg !== 'number' || typeof bg !== 'number' || state.blended || !Number.isFinite(size) ||
            style.textShadow !== 'none' || (style.webkitTextFillColor && style.webkitTextFillColor !== style.color)) {
            contrast.skipped++;
            return;
        }
        contrast.tested++;
        const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        const target = size >= 24 || (size >= 56 / 3 && parseInt(style.fontWeight, 10) >= 700) ? 3 : 4.5;
        if (ratio < target) {
            add('1.4.3 contrast', 'issue', 'high', node,
                'Estimated text contrast is ' + (Math.floor(ratio * 100) / 100).toFixed(2) + ':1. This text needs ' + target + ':1.',
                'Adjust the text or solid background colour. For example, try #1e293b on white.',
                'Measure again in the rendered theme, including hover and focus states.');
        }
    }

    const references = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns',
        'aria-activedescendant', 'aria-details', 'aria-errormessage', 'aria-flowto'];
    function checkReferences(node) {
        for (const key of references) {
            if (!has(node, key) || !attr(node, key)) continue;
            const links = tokens(attr(node, key));
            if (links.some(id => ids.get(id) === null)) {
                add('1.3.1 duplicate-id', 'issue', 'high', node, key + ' points to a repeated ID.',
                    'Give each target a unique ID and update its references.', 'Inspect the relationship in the accessibility tree.');
            }
            if (count === elements.length && links.some(id => !ids.has(id))) {
                add('4.1.2 aria-reference', 'issue', 'high', node, key + ' refers to a missing element.',
                    'Use the ID of an existing target. Remove stale references.', 'Open and close the component and check its relationships again.');
            }
        }
        if (tag(node) === 'label' && attr(node, 'for')) {
            const id = attr(node, 'for');
            if (ids.get(id) === null || (!ids.has(id) && count === elements.length)) {
                add('1.3.1 label-reference', 'issue', 'high', node, 'The label target is missing or ambiguous.',
                    'Match the label for attribute to one unique control ID.', 'Click the label and check which field receives focus.');
            }
        }
    }

    function inspect(node, state, style) {
        const name = tag(node);
        const role = attr(node, 'role').toLowerCase();
        const type = attr(node, 'type').toLowerCase();
        const tab = attr(node, 'tabindex');
        const link = (name === 'a' || name === 'area') && has(node, 'href');
        const field = /^(select|textarea)$/.test(name) || (name === 'input' && !/^(button|submit|reset|image|hidden)$/.test(type));
        const native = link || field || name === 'button' || (name === 'input' && type !== 'hidden');
        const interactive = /^(link|button|checkbox|radio|switch|textbox|combobox|listbox|slider|spinbutton|tab|menuitem)$/.test(role);
        if (name === 'input' && type === 'hidden') return;
        if (!has(node, 'disabled') && ((state.ariaHidden && ((native && tab !== '-1') || (tab !== '' && Number(tab) >= 0))) ||
            Number(tab) > 0 || (interactive && !native && (!tab || Number(tab) < 0 || !Number.isInteger(Number(tab)))))) {
            add('2.4.3 focus-order', 'manual_review', 'high', node,
                'Tab order or keyboard access may not match the accessible control.',
                'Prefer a native control. Avoid positive tabindex and keep focus out of hidden regions.',
                'Use Tab and Shift+Tab in both directions. Activate with Enter or Space.');
        }
        if (state.ariaHidden) return;
        // A small box is only a candidate. Spacing, inline text and equivalent
        // controls can satisfy 2.5.8 and cannot be established from size alone.
        if (!snapshot && (native || interactive) && !has(node, 'disabled') && typeof node.getBoundingClientRect === 'function') {
            const { width, height } = node.getBoundingClientRect();
            if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 && (width < 24 || height < 24)) {
                add('2.5.8 target-size', 'manual_review', 'medium', node,
                    'The target is smaller than 24 CSS pixels in at least one direction.',
                    'Check the spacing and inline exceptions. Where needed, enlarge the hit area to at least 24 by 24 CSS pixels.',
                    'At normal zoom, check whether a 24-pixel circle centred on this target overlaps nearby targets or their spacing circles.');
            }
        }
        checkReferences(node);
        if (name === 'img' || role === 'img' || (name === 'input' && type === 'image')) {
            const decorative = /^(presentation|none)$/.test(role);
            const alternative = !!attr(node, 'alt') || named(node, true);
            if ((decorative && alternative) || (has(node, 'alt') && !attr(node, 'alt') && (role === 'img' || tab === '0'))) {
                add('1.1.1 decorative-image', 'manual_review', 'medium', node, 'The image sends conflicting signals about its purpose.',
                    'Use alt="" for decoration. Give meaningful images a name and remove presentation roles.',
                    'Check whether a screen reader announces only useful information.');
            } else if (!alternative && (!has(node, 'alt') || name === 'input' || role === 'img') && !decorative) {
                add('1.1.1 image-alt', 'issue', 'high', node, 'No text alternative was found for this image.',
                    'Describe the purpose in alt. Use alt="" only for decoration.', 'Disable images and confirm that the purpose is still clear.');
            } else if (name === 'img' && !decorative && !has(node, 'alt')) {
                add('1.1.1 image-fallback', 'manual_review', 'medium', node, 'This image has a fallback name but no alt attribute.',
                    'Add a concise alt that matches the image purpose and the existing accessible name.',
                    'Disable images and check the fallback in the page and the accessibility tree.');
            }
        }
        if (field || /^(textbox|combobox|listbox|spinbutton|slider|checkbox|radio|switch)$/.test(role)) {
            if (!named(node, field)) {
                add('4.1.2 field-name', 'issue', 'high', node, 'This field has no detectable accessible name.',
                    'Add a visible label, for example <label for="email">Email</label> paired with id="email".',
                    'Focus the field and confirm that the screen reader announces its purpose.');
            }
        } else if (name === 'button' || link || role === 'button' || role === 'link') {
            if (!(name === 'area' && attr(node, 'alt')) && !named(node, false)) {
                add(link || role === 'link' ? '2.4.4 link-name' : '4.1.2 button-name', 'issue', 'high', node,
                    'No accessible name was detected for this action.', 'Provide clear text such as "View basket" or an equivalent accessible label.',
                    'Read the links or controls list without surrounding text.');
            }
        } else if (name === 'input' && type === 'button' && !named(node, true)) {
            add('4.1.2 input-button', 'manual_review', 'medium', node, 'Button values are excluded from this scan.',
                'Give the button an unambiguous action label.', 'Verify the computed name in the accessibility tree.');
        }
        if (/^h[1-6]$/.test(name) || role === 'heading') {
            const level = Number(attr(node, 'aria-level') || name.slice(1));
            if (!named(node, false) || !Number.isInteger(level) || level < 1 || level > lastHeading + 1) {
                add('1.3.1 heading-order', 'manual_review', 'medium', node, 'A heading may be empty or skip a level.',
                    'Give each section a descriptive heading and nest levels by topic.', 'Read just the headings in order and check the outline.');
            }
            if (Number.isInteger(level) && level > 0) lastHeading = level;
        }
        checkText(node, state, style);
    }

    // Build the reference index first so labels and descriptions may follow controls.
    for (let i = 0; i < count; i++) {
        const node = elements[i];
        const id = attr(node, 'id');
        if (id) ids.set(id, ids.has(id) ? null : node);
        if (tag(node) === 'label' && attr(node, 'for')) {
            const key = attr(node, 'for');
            if (!labels.has(key)) labels.set(key, []);
            labels.get(key).push(node);
        }
        if (tag(node) === 'script' && !has(node, 'src')) scripts.push(node);
        if (tag(node) === 'iframe' || tag(node) === 'frame') frames++;
        if (tag(node).includes('-') || node.shadowRoot) components++;
        const parent = states.get(node.parentElement);
        const state = {
            index: i + 1, children: 0, position: parent ? ++parent.children : 1,
            hidden: parent?.hidden || has(node, 'hidden') || has(node, 'inert') || /^(script|style|template|noscript|head)$/.test(tag(node)),
            ariaHidden: parent?.ariaHidden || attr(node, 'aria-hidden') === 'true',
            editable: parent?.editable || has(node, 'contenteditable')
        };
        states.set(node, state);
        if (state.hidden) continue;
        const style = view.getComputedStyle(node);
        state.hidden = style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse';
        if (state.hidden) continue;
        state.style = style;
        const bg = style.backgroundImage === 'none' ? rgb(style.backgroundColor) : null;
        state.background = bg === 'clear' ? parent?.background : bg;
        state.blended = parent?.blended || Number(style.opacity) < 1 || style.filter !== 'none' || style.mixBlendMode !== 'normal';
    }
    const language = attr(doc.documentElement, 'lang');
    let validLanguage = false;
    try {
        validLanguage = !!language && Intl.getCanonicalLocales(language).length === 1;
    } catch (error) {
        if (error.name !== 'RangeError') throw error;
    }
    if (!validLanguage) {
        add('3.1.1 page-language', 'issue', 'high', doc.documentElement, 'The page language is missing or malformed.',
            'Set a valid language tag on html, such as lang="en" for English.', 'Listen to the page with a multilingual screen reader.');
    }

    for (let i = 0; i < count; i++) {
        const node = elements[i];
        const state = states.get(node);
        if (!state.hidden) inspect(node, state, state.style);
    }
    if (count !== elements.length || omitted || doc.readyState === 'loading') {
        add('scope.partial', 'unknown', 'high', null, 'The page was loading or exceeded the scan limits. Additional findings omitted: ' + omitted + '.',
            'Check a smaller, fully loaded section. The limits are 12,000 elements and 150 element findings.', 'Rescan after the page settles and after each round of fixes.');
    }
    if (frames || components) {
        add('scope.boundaries', 'unknown', 'medium', null, 'Frames: ' + frames + '. Possible shadow hosts: ' + components + '. Their internal documents and shadow trees were excluded.',
            'Check embedded content and custom controls separately.', 'Test focus entry and exit, keyboard access and accessible names.');
    }
    if (contrast.skipped || snapshot) {
        add('1.4.3 contrast-scope', 'unknown', 'medium', null, 'Text samples without a reliable colour pair: ' + contrast.skipped + '.' +
            (snapshot ? ' External styles and page scripts were blocked for this snapshot.' : ''),
            'Measure the live text over gradients, images and translucent backgrounds.', 'Check the least legible area in each theme and interaction state.');
    }

    const consent = readStorefrontConsent(scripts, layer);
    const live = consent.source === 'dataLayer';
    const sequence = consent.order === 'update-first';
    const defaults = consent.events.filter(event => event.phase === 'default');
    if (consent.events.length && !defaults.length) {
        add('consent.default', 'unknown', 'high', null, 'Updates are visible but the initial default is missing from this evidence.',
            'Check for an earlier default before the first tag, including configuration supplied by a tag manager.',
            'Inspect the first commands in a new session before interacting with the banner.');
    } else if (defaults.some(event => Object.values(event.values).includes('granted'))) {
        add('consent.default', 'manual_review', 'high', null, 'A visible default includes a granted signal.',
            'Check the applicable region and whether the visitor already made a choice. Confirm how the banner restores that choice.',
            'Compare a fresh visit with a return visit after refusal.');
    }
    if (consent.events.length) {
        const missing = Object.keys(consent.afterUpdate).filter(key => consent.events.every(event => event.values[key] === 'unknown'));
        if (missing.length) {
            add('consent.signals', 'unknown', 'medium', null, 'No readable value was found for ' + missing.join(', ') + '.',
                'Check the mapping between the banner categories and these signals, including any external configuration.',
                'Compare each signal before and after the visitor changes the relevant category.');
        }
    }
    add('consent.history', live && consent.order !== 'unknown' ? 'manual_review' : 'unknown', sequence ? 'high' : 'medium', null,
        sequence ? 'An update precedes the first visible default in the retained queue.' :
            live ? 'Only retained queue entries are visible. They cannot prove when tags ran or who gave consent.' :
                'Runtime history is unknown. Inline declarations cannot prove execution or a visitor choice.',
        'Set defaults before tags run. Update the four consent signals when the visitor makes or changes a choice.',
        'In a fresh session compare the queue before choice, after refusal, after acceptance and after withdrawal.');
    add('checkout.keyboard', 'manual_review', 'high', null, 'Keyboard access and focus visibility need a live check.',
        'Keep focus visible and unobscured in the basket, consent dialog and payment steps. Return focus when dialogs close.',
        'Complete checkout using only Tab, Shift+Tab, Enter, Space and Escape.');
    add('checkout.errors', 'manual_review', 'high', null, 'Validation, order confirmation and status announcements need a live check.',
        'Associate errors with fields and announce changes to totals. Let customers review the order before payment.',
        'Submit an incomplete test order. Correct each field with a screen reader and review the total.');
    add('checkout.reflow', 'manual_review', 'medium', null, 'Reflow, target size and alternatives to dragging require review.',
        'Keep controls reachable on narrow screens. Allow enough space around small targets and provide a button alternative to dragging.',
        'Test at 320 CSS pixels and 200% zoom. Check the quantity, removal and payment controls.');
    return { version: 1, mode: snapshot ? 'snapshot' : 'live', scanned: count, contrast, consent, findings };
}

/* Read a retained gtag queue without calling page functions. Static declarations
 * are a fallback for script-blocked snapshots. They never establish runtime order.
 */
function readStorefrontConsent(scripts, layer) {
    'use strict';
    const keys = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
    const events = [];
    const empty = () => Object.fromEntries(keys.map(key => [key, 'unknown']));
    let partial = false;
    let regional = false;
    let afterUpdate = empty();

    function own(record, key) {
        if (!record || typeof record !== 'object') return undefined;
        const desc = Object.getOwnPropertyDescriptor(record, key);
        if (!desc) return undefined;
        if (!Object.hasOwn(desc, 'value')) {
            partial = true;
            return undefined;
        }
        return desc.value;
    }

    function record(phase, payload) {
        if (phase !== 'default' && phase !== 'update') {
            partial = true;
            return;
        }
        if (!payload || typeof payload !== 'object' || events.length >= 40) {
            partial = true;
            return;
        }
        const values = empty();
        const restricted = own(payload, 'region') !== undefined;
        regional ||= restricted;
        for (const key of keys) {
            const value = own(payload, key);
            if (value === 'granted' || value === 'denied') values[key] = value;
            else if (value !== undefined) partial = true;
        }
        if (keys.every(key => values[key] === 'unknown')) partial = true;
        events.push({ phase, regional: restricted, values });
    }

    try {
        if (Array.isArray(layer)) {
            const length = own(layer, 'length');
            if (!Number.isSafeInteger(length) || length < 0) throw new Error('Invalid queue length.');
            if (length > 2000) partial = true;
            for (let i = 0; i < Math.min(length, 2000); i++) {
                const entry = own(layer, String(i));
                if (own(entry, '0') === 'consent') record(own(entry, '1'), own(entry, '2'));
            }
        }
    } catch {
        // A revoked proxy or a compartment access error makes the history incomplete.
        partial = true;
    }

    const runtime = events.length > 0;
    if (!runtime) {
        // A deliberately small lexer accepts only direct gtag calls and flat,
        // quoted literals. Ignore comments, strings and dynamic expressions.
        const token = /\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|\x60(?:\\[\s\S]|[^\x60\\])*\x60|[\w$]+|[^\s]/gy;
        const literal = word => /^(['"])[a-z_]+\1$/.test(word) ? word.slice(1, -1) : '';
        let left = 300000;
        for (const script of scripts) {
            const type = (script.getAttribute('type') || '').toLowerCase().trim();
            if (type && !/^(?:text|application)\/(?:java|ecma)script$|^module$|^application\/x-storefront-inert$/.test(type)) continue;
            const source = script.textContent || '';
            if (source.length > left) {
                partial = true;
                break;
            }
            left -= source.length;
            if (!source.includes('consent')) continue;
            const words = [];
            token.lastIndex = 0;
            let part;
            while ((part = token.exec(source))) {
                if (/^\s|^\/[/*]/.test(part[0])) continue;
                words.push(part[0]);
            }
            for (let i = 0; i < words.length; i++) {
                if (words[i] !== 'gtag' || words[i + 1] !== '(' || literal(words[i + 2]) !== 'consent' ||
                    words[i + 3] !== ',' || words[i + 5] !== ',' || words[i + 6] !== '{') continue;
                const phase = literal(words[i + 4]);
                const payload = Object.create(null);
                let j = i + 7;
                while (j < words.length && words[j] !== '}') {
                    const key = literal(words[j]) || words[j];
                    if (words[j + 1] !== ':') break;
                    if (key === 'region') {
                        payload.region = true;
                        if (words[j + 2] === '[') {
                            j += 3;
                            while (j < words.length && (words[j] === ',' || /^['"][A-Za-z0-9-]+['"]$/.test(words[j]))) j++;
                            if (words[j++] !== ']') break;
                        } else j += 3;
                    } else {
                        if (keys.includes(key)) payload[key] = literal(words[j + 2]);
                        j += 3;
                    }
                    if (words[j] === ',') j++;
                    else break;
                }
                if (words[j] === '}' && words[j + 1] === ')') record(phase, payload);
                else partial = true;
            }
        }
    }

    let order = 'unknown';
    if (runtime && !partial) {
        const firstDefault = events.findIndex(event => event.phase === 'default');
        const firstUpdate = events.findIndex(event => event.phase === 'update');
        if (firstDefault >= 0 && firstUpdate >= 0) {
            order = firstUpdate < firstDefault ? 'update-first' : 'default-first';
        }
        // Do not guess which regional defaults apply, or merge an incomplete history.
        if (order === 'default-first' && !regional) {
            const state = empty();
            for (const event of events) {
                for (const key of keys) {
                    if (event.values[key] !== 'unknown') state[key] = event.values[key];
                }
                if (event.phase === 'update') afterUpdate = { ...state };
            }
        }
    }
    return {
        source: runtime ? 'dataLayer' : events.length ? 'inline' : 'unknown',
        events, order, afterUpdate, partial
    };
}

