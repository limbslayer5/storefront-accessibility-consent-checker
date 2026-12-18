<?php
/**
 * Plugin Name: Storefront Accessibility & Consent Checker
 * Description: Check a public page for common WCAG 2.2 issues and Google Consent Mode v2 signals in your browser.
 * Version: 1.0.0
 * Author: EAA Fix Pack
 * Requires at least: 6.4
 * Requires PHP: 8.0
 * License: GPLv2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: storefront-accessibility-consent-checker
 *
 * @package StorefrontAccessibilityConsentChecker
 */

defined( 'ABSPATH' ) || exit;

/**
 * Register the checker under Tools and scope its assets to that screen.
 */
function sfacc_admin_menu(): void {
	$screen = add_management_page(
		__( 'Storefront Accessibility & Consent Checker', 'storefront-accessibility-consent-checker' ),
		__( 'Storefront Checker', 'storefront-accessibility-consent-checker' ),
		'manage_options',
		'storefront-accessibility-consent-checker',
		'sfacc_render_page'
	);

	if ( $screen ) {
		add_action( 'load-' . $screen, 'sfacc_load_screen' );
	}
}
add_action( 'admin_menu', 'sfacc_admin_menu' );

/**
 * Add the enqueue callback only while loading this Tools screen.
 */
function sfacc_load_screen(): void {
	if ( current_user_can( 'manage_options' ) ) {
		add_action( 'admin_enqueue_scripts', 'sfacc_enqueue_assets' );
	}
}

/**
 * Enqueue local scripts and styles in dependency order.
 */
function sfacc_enqueue_assets(): void {
	$assets = plugin_dir_url( __FILE__ ) . 'assets/';
	wp_enqueue_style( 'sfacc-report', $assets . 'report.css', array(), '1.0.0' );
	wp_enqueue_style( 'sfacc-admin', $assets . 'admin.css', array( 'sfacc-report' ), '1.0.0' );
	wp_enqueue_script( 'sfacc-audit', $assets . 'audit.js', array(), '1.0.0', true );
	wp_enqueue_script( 'sfacc-report', $assets . 'report.js', array(), '1.0.0', true );
	wp_enqueue_script( 'sfacc-admin', $assets . 'admin.js', array( 'sfacc-audit', 'sfacc-report', 'wp-i18n' ), '1.0.0', true );
	wp_set_script_translations( 'sfacc-admin', 'storefront-accessibility-consent-checker' );
}

/**
 * Require a public, published page even if the viewer knows a password.
 *
 * @param mixed $page Candidate page.
 */
function sfacc_is_public_page( $page ): bool {
	return $page instanceof WP_Post
		&& 'page' === $page->post_type
		&& 'publish' === $page->post_status
		&& '' === $page->post_password
		&& is_post_publicly_viewable( $page );
}

/**
 * Compare HTTP origins using the effective port. Reject ambiguous URLs.
 *
 * @param string $url Absolute URL.
 */
function sfacc_origin( string $url ): string {
	$parts = wp_parse_url( $url );
	if ( ! is_array( $parts ) || empty( $parts['scheme'] ) || empty( $parts['host'] )
		|| isset( $parts['user'] ) || isset( $parts['pass'] ) || isset( $parts['fragment'] )
		|| str_contains( $url, '\\' ) || preg_match( '/[\x00-\x20\x7f]/', $url ) ) {
		return '';
	}

	$scheme = strtolower( $parts['scheme'] );
	if ( ! in_array( $scheme, array( 'http', 'https' ), true ) ) {
		return '';
	}
	$port = $parts['port'] ?? ( 'https' === $scheme ? 443 : 80 );
	return $scheme . '://' . strtolower( $parts['host'] ) . ':' . $port;
}

/**
 * Derive the target from WordPress and verify it resolves to the same page.
 *
 * @param int $page_id Requested page ID.
 */
function sfacc_scan_url( int $page_id ): string {
	if ( $page_id < 1 ) {
		return '';
	}
	$page = get_post( $page_id );
	if ( ! sfacc_is_public_page( $page ) ) {
		return '';
	}
	$url = get_permalink( $page );
	if ( ! is_string( $url ) ) {
		return '';
	}
	$origin = sfacc_origin( $url );
	$query  = wp_parse_url( $url, PHP_URL_QUERY );
	if ( '' === $origin || sfacc_origin( home_url( '/' ) ) !== $origin || sfacc_origin( admin_url() ) !== $origin
		|| ( null !== $query && 'page_id=' . $page_id !== $query )
		|| $page_id !== url_to_postid( $url ) ) {
		return '';
	}
	return $url;
}

/**
 * Display the page picker and start a scan only after a valid submission.
 */
function sfacc_render_page(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( esc_html__( 'You cannot access this screen.', 'storefront-accessibility-consent-checker' ), '', array( 'response' => 403 ) );
		return;
	}

	$page_id   = 0;
	$scan_url  = '';
	$submitted = isset( $_POST['sfacc_page_id'] );
	if ( $submitted ) {
		// Require the form's nonce in POST before WordPress checks the request.
		if ( empty( $_POST['sfacc_nonce'] ) || ! is_string( $_POST['sfacc_nonce'] ) ) {
			wp_die( esc_html__( 'Reload the checker and submit the form again.', 'storefront-accessibility-consent-checker' ), '', array( 'response' => 403 ) );
			return;
		}
		check_admin_referer( 'sfacc_scan', 'sfacc_nonce' );
		$selection = is_string( $_POST['sfacc_page_id'] ) ? sanitize_text_field( wp_unslash( $_POST['sfacc_page_id'] ) ) : '';
		if ( preg_match( '/^[1-9][0-9]*$/D', $selection ) && (string) absint( $selection ) === $selection ) {
			$page_id  = absint( $selection );
			$scan_url = sfacc_scan_url( $page_id );
		}
	}

	$pages = get_pages(
		array(
			'post_type'    => 'page',
			'post_status'  => 'publish',
			'sort_column'  => 'post_title',
			'hierarchical' => false,
		)
	);
	if ( ! is_array( $pages ) ) {
		wp_die( esc_html__( 'WordPress could not load the page list. Reload the checker to try again.', 'storefront-accessibility-consent-checker' ), '', array( 'response' => 503 ) );
		return;
	}
	$pages = array_filter( $pages, 'sfacc_is_public_page' );
	?>
	<div class="wrap sfacc-admin">
		<h1><?php echo esc_html( get_admin_page_title() ); ?></h1>
		<p><?php esc_html_e( 'Check one published page for common WCAG 2.2 issues and Google Consent Mode v2 signals. Your browser requests the public HTML without your login cookies. The report stays in this tab unless you copy or download it.', 'storefront-accessibility-consent-checker' ); ?></p>
		<p id="sfacc-limits"><?php esc_html_e( 'This snapshot uses inline styles only. It skips page scripts, external stylesheets, images and embedded content. Confirm layout, contrast, keyboard use and consent behavior on the live page. A scan cannot establish compliance.', 'storefront-accessibility-consent-checker' ); ?></p>
		<?php if ( $submitted && '' === $scan_url ) : ?>
			<div class="notice notice-error inline" role="alert">
				<p><?php esc_html_e( 'Choose a published, public page without a password. Its permalink must resolve to that page on the same origin as this dashboard.', 'storefront-accessibility-consent-checker' ); ?></p>
			</div>
		<?php endif; ?>
		<?php if ( empty( $pages ) ) : ?>
			<p><?php esc_html_e( 'There are no public pages to check. Publish a page without a password to get started.', 'storefront-accessibility-consent-checker' ); ?></p>
		<?php else : ?>
			<form method="post" action="<?php echo esc_url( admin_url( 'tools.php?page=storefront-accessibility-consent-checker' ) ); ?>">
				<?php wp_nonce_field( 'sfacc_scan', 'sfacc_nonce', false ); ?>
				<label for="sfacc-page"><?php esc_html_e( 'Public page', 'storefront-accessibility-consent-checker' ); ?></label>
				<select id="sfacc-page" name="sfacc_page_id" required aria-describedby="sfacc-limits">
					<option value=""><?php esc_html_e( 'Choose a page', 'storefront-accessibility-consent-checker' ); ?></option>
					<?php foreach ( $pages as $page ) : ?>
						<option value="<?php echo esc_attr( (string) $page->ID ); ?>" <?php selected( $page_id, $page->ID ); ?>>
							<?php
							printf(
								/* translators: 1: Page title, 2: Page ID. */
								esc_html__( '%1$s (ID %2$d)', 'storefront-accessibility-consent-checker' ),
								esc_html( get_the_title( $page ) ),
								(int) $page->ID
							);
							?>
						</option>
					<?php endforeach; ?>
				</select>
				<?php submit_button( __( 'Scan page', 'storefront-accessibility-consent-checker' ), 'primary', 'sfacc_submit', false ); ?>
			</form>
		<?php endif; ?>
		<?php if ( '' !== $scan_url ) : ?>
			<section id="sfacc-scan" data-page-url="<?php echo esc_url( $scan_url ); ?>">
				<h2><?php esc_html_e( 'Scan results', 'storefront-accessibility-consent-checker' ); ?></h2>
				<p id="sfacc-status" role="status"><?php esc_html_e( 'Checking the public page…', 'storefront-accessibility-consent-checker' ); ?></p>
				<noscript><?php esc_html_e( 'Enable JavaScript in your browser to run a scan.', 'storefront-accessibility-consent-checker' ); ?></noscript>
				<div id="sfacc-results"></div>
			</section>
		<?php endif; ?>
	</div>
	<?php
}
