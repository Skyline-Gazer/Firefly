import { describe, expect, it, vi, beforeEach } from "vitest";
import { ensurePagefindLoaded } from "./pagefind-client";

describe("ensurePagefindLoaded", () => {
	beforeEach(() => {
		vi.stubGlobal("window", {
			pagefind: undefined,
			__loadPagefind: undefined,
		});
	});

	it("no-ops when pagefind is already present", async () => {
		const load = vi.fn();
		window.pagefind = {
			search: () => Promise.resolve({ results: [] }),
		};
		window.__loadPagefind = load;
		await ensurePagefindLoaded();
		expect(load).not.toHaveBeenCalled();
	});

	it("awaits the shared loader promise", async () => {
		let resolveLoad!: () => void;
		const loading = new Promise<void>((r) => {
			resolveLoad = r;
		});
		const load = vi.fn(() => loading);
		window.__loadPagefind = load;
		const pending = ensurePagefindLoaded();
		expect(load).toHaveBeenCalledOnce();
		resolveLoad();
		await pending;
	});
});