/* global scanStorefront, StorefrontReport, wp */
( function () {
	'use strict';

	const panel = document.getElementById( 'sfacc-scan' );
	if ( ! panel || panel.dataset.sfaccStarted ) {
		return;
	}
	// Each validated form submission creates a fresh panel. A second script
	// execution on this panel must not repeat the request or append another link.
	panel.dataset.sfaccStarted = 'true';

	const { __ } = wp.i18n;
	const status = document.getElementById( 'sfacc-status' );
	const results = document.getElementById( 'sfacc-results' );
	const byteLimit = 2 * 1024 * 1024;
	const timeLimit = 15000;
	const policy = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; frame-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; connect-src 'none'";
	const shell = '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="' +
		policy + '"><meta name="referrer" content="no-referrer"></head><body></body></html>';

	class SnapshotError extends Error {}

	// The server supplies a verified permalink. Check the browser's own origin too.
	async function readPage( signal ) {
		const url = new URL( panel.dataset.pageUrl );
		if ( ! [ 'https:', 'http:' ].includes( url.protocol ) || url.origin !== window.location.origin ||
			url.username || url.password || url.hash ) {
			throw new SnapshotError( __( 'Choose a page on the same origin as this dashboard.', 'storefront-accessibility-consent-checker' ) );
		}

		const response = await fetch( url.href, {
			mode: 'same-origin',
			credentials: 'omit',
			redirect: 'error',
			referrerPolicy: 'no-referrer',
			cache: 'no-store',
			signal,
		} );
		if ( response.status !== 200 || response.redirected || response.url !== url.href ||
			! /^text\/html(?:\s*;|$)/i.test( response.headers.get( 'Content-Type' ) || '' ) ||
			! response.body || ! response.body.getReader ) {
			throw new SnapshotError( __( 'The page did not return public HTML at its permalink. Check that it opens while signed out.', 'storefront-accessibility-consent-checker' ) );
		}

		const tooLarge = __( 'The HTML exceeds the 2 MiB scan limit. Choose a smaller page.', 'storefront-accessibility-consent-checker' );
		if ( Number( response.headers.get( 'Content-Length' ) ) > byteLimit ) {
			throw new SnapshotError( tooLarge );
		}
		const reader = response.body.getReader();
		const decoder = new TextDecoder( 'utf-8', { fatal: true } );
		let total = 0;
		let source = '';
		while ( true ) {
			const { done, value } = await reader.read();
			if ( done ) {
				break;
			}
			total += value.byteLength;
			if ( total > byteLimit ) {
				throw new SnapshotError( tooLarge );
			}
			source += decoder.decode( value, { stream: true } );
		}
		source += decoder.decode();
		if ( ! source.trim() ) {
			throw new SnapshotError( __( 'The page returned empty HTML.', 'storefront-accessibility-consent-checker' ) );
		}
		return source;
	}

	// A template's owner document has no browsing context. Never parse page markup
	// in the dashboard or concatenate it into the frame's trusted srcdoc.
	function preparePage( source ) {
		const template = document.createElement( 'template' );
		const inert = template.content.ownerDocument;
		if ( inert === document || inert.defaultView ) {
			throw new Error( 'No inert document available' );
		}
		const tree = inert.createElement( 'html' );
		tree.innerHTML = source;

		// Fragment parsing omits the outer html tag. Preserve its language and style.
		const opening = /^(?:\s|<!doctype\b[^>]*>|<!--(?:[^-]|-(?!->))*-->)*<html(?=[\s>])((?:[^>"']|"[^"]*"|'[^']*')*)>/i.exec( source.slice( 0, 65536 ) );
		if ( opening ) {
			template.innerHTML = '<div' + opening[ 1 ] + '></div>';
			const attributes = template.content.firstElementChild;
			for ( const name of [ 'lang', 'dir', 'class', 'id', 'style' ] ) {
				if ( attributes.hasAttribute( name ) ) {
					tree.setAttribute( name, attributes.getAttribute( name ) );
				}
			}
		}

		const forbidden = 'base, meta, link, iframe, frame, frameset, object, embed, applet, portal, fencedframe, template, noscript, animate, animateMotion, animateTransform, set, discard';
		for ( const node of tree.querySelectorAll( forbidden ) ) {
			node.remove();
		}
		for ( const node of tree.querySelectorAll( '*' ) ) {
			const tag = node.localName.toLowerCase();
			if ( tag === 'script' ) {
				const type = ( node.getAttribute( 'type' ) || '' ).trim();
				if ( node.hasAttribute( 'src' ) || ! /^(?:module|(?:text|application)\/(?:java|ecma)script)?$/i.test( type ) ) {
					node.remove();
					continue;
				}
				// Keep only script text for static consent checks.
				node.setAttribute( 'type', 'application/x-storefront-inert' );
			}
			for ( const name of node.getAttributeNames() ) {
				if ( name === 'href' && ( tag === 'a' || tag === 'area' ) && node.namespaceURI === 'http://www.w3.org/1999/xhtml' ) {
					// Retain link semantics for name checks without the original destination.
					node.setAttribute( name, 'about:blank' );
				} else if ( /^on/i.test( name ) || /^(?:href|src|srcset|srcdoc|imagesrcset|attributionsrc|ping|poster|background|manifest|data|action|formaction|autofocus|target|nonce|is|xlink:href)$/i.test( name ) ) {
					node.removeAttribute( name );
				}
			}
		}
		return tree;
	}

	// Load an empty CSP-protected document first, so page markup cannot precede
	// the policy, supply a base URL or trigger a refresh during parsing.
	function openFrame( frame, signal ) {
		if ( ! ( 'srcdoc' in frame ) || ! ( 'sandbox' in frame ) || signal.aborted ) {
			throw new Error( 'Sandbox unavailable' );
		}
		frame.className = 'sfacc-snapshot';
		frame.tabIndex = -1;
		frame.setAttribute( 'aria-hidden', 'true' );
		frame.setAttribute( 'inert', '' );
		frame.setAttribute( 'sandbox', 'allow-same-origin' );
		frame.referrerPolicy = 'no-referrer';
		return new Promise( ( resolve, reject ) => {
			const abort = () => reject( new Error( 'Snapshot timeout' ) );
			signal.addEventListener( 'abort', abort, { once: true } );
			frame.addEventListener( 'load', () => {
				signal.removeEventListener( 'abort', abort );
				try {
					const doc = frame.contentDocument;
					if ( ! doc || doc.URL !== 'about:srcdoc' || doc.head?.firstElementChild?.content !== policy ) {
						throw new Error( 'Snapshot policy unavailable' );
					}
					resolve( doc );
				} catch ( error ) {
					reject( error );
				}
			}, { once: true } );
			frame.srcdoc = shell;
			panel.appendChild( frame );
		} );
	}

	function inspectPage( doc, tree ) {
		const head = tree.querySelector( 'head' );
		const body = tree.querySelector( 'body' );
		if ( ! head || ! body ) {
			throw new Error( 'Incomplete page' );
		}
		for ( const name of tree.getAttributeNames() ) {
			doc.documentElement.setAttribute( name, tree.getAttribute( name ) );
		}
		for ( const child of head.children ) {
			doc.head.appendChild( doc.importNode( child, true ) );
		}
		doc.body.replaceWith( doc.importNode( body, true ) );
		return scanStorefront( doc, doc.defaultView, null );
	}

	function addReviewLink() {
		const aside = document.createElement( 'aside' );
		aside.className = 'sfacc-review';
		const heading = document.createElement( 'h3' );
		heading.textContent = __( 'Optional paid manual review', 'storefront-accessibility-consent-checker' );
		aside.appendChild( heading );
		const note = document.createElement( 'p' );
		note.textContent = __( 'These links open EAA Fix Pack in a new tab. They identify this plugin as the source, without sharing your page address or report.', 'storefront-accessibility-consent-checker' );
		aside.appendChild( note );
		const link = document.createElement( 'a' );
		link.textContent = __( 'Compare EAA Fix Pack plans · Core €290 or Agency €590', 'storefront-accessibility-consent-checker' );
		link.href = 'https://eaafixpack.com/?utm_source=wporg&utm_medium=plg';
		link.rel = 'noreferrer noopener nofollow';
		link.target = '_blank';
		aside.appendChild( link );
		const agencyLink = document.createElement( 'a' );
		agencyLink.textContent = __( 'For agencies: White-Label EAA & margin calculator (€590 / €1,500 mo)', 'storefront-accessibility-consent-checker' );
		agencyLink.href = 'https://eaafixpack.com/agency-whitelabel-eaa.html?utm_source=wporg&utm_medium=plugin&angle=whitelabel_margin';
		agencyLink.rel = 'noreferrer noopener nofollow';
		agencyLink.target = '_blank';
		aside.appendChild( agencyLink );
		panel.appendChild( aside );
	}

	async function run() {
		const controller = new AbortController();
		const timer = setTimeout( () => controller.abort(), timeLimit );
		const frame = document.createElement( 'iframe' );
		try {
			const source = await readPage( controller.signal );
			const tree = preparePage( source );
			const doc = await openFrame( frame, controller.signal );
			const report = inspectPage( doc, tree );
			StorefrontReport.mount( results, report );
			status.textContent = __( 'Scan complete. Check the findings against the live page.', 'storefront-accessibility-consent-checker' );
			addReviewLink();
		} catch ( error ) {
			results.replaceChildren();
			status.textContent = controller.signal.aborted
				? __( 'The scan timed out after 15 seconds. Try again or choose a smaller page.', 'storefront-accessibility-consent-checker' )
				: error instanceof SnapshotError ? error.message
					: __( 'Could not scan this page. Check its public permalink, redirects and UTF-8 encoding, then try again.', 'storefront-accessibility-consent-checker' );
		} finally {
			clearTimeout( timer );
			controller.abort();
			frame.remove();
		}
	}

	run();
}() );
