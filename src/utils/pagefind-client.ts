/** Document events emitted by Navbar.astro when Pagefind finishes loading. */
export const PAGEFIND_READY_EVENT = "pagefindready";
export const PAGEFIND_ERROR_EVENT = "pagefindloaderror";

export type PagefindLoadState = "ready" | "failed";

/**
 * Wait for the single Navbar-mounted Pagefind loader (`window.__loadPagefind`).
 * Safe if load already completed or is in flight.
 */
export async function ensurePagefindLoaded(): Promise<PagefindLoadState> {
	if (typeof window === "undefined") return "failed";
	if (window.__pagefindLoadFailed) return "failed";
	if (window.pagefind) return "ready";
	const load = window.__loadPagefind?.();
	if (load) await load.catch(() => undefined);
	if (window.__pagefindLoadFailed) return "failed";
	return window.pagefind ? "ready" : "failed";
}
