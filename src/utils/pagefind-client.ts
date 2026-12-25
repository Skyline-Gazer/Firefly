/** Document events emitted by Navbar.astro when Pagefind finishes loading. */
export const PAGEFIND_READY_EVENT = "pagefindready";
export const PAGEFIND_ERROR_EVENT = "pagefindloaderror";

/**
 * Wait for the single Navbar-mounted Pagefind loader (`window.__loadPagefind`).
 * Safe if load already completed or is in flight.
 */
export async function ensurePagefindLoaded(): Promise<void> {
	if (typeof window === "undefined") return;
	if (window.pagefind) return;
	const load = window.__loadPagefind?.();
	if (load) await load.catch(() => undefined);
}