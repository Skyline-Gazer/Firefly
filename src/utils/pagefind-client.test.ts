import { beforeEach, describe, expect, it, vi } from "vitest";
import { ensurePagefindLoaded } from "./pagefind-client";

describe("ensurePagefindLoaded", () => {
	beforeEach(() => {
		vi.stubGlobal("window", {
			pagefind: undefined,
			__loadPagefind: undefined,
			__pagefindLoadFailed: undefined,
		});
	});

	it("no-ops when pagefind is already present", async () => {
		const load = vi.fn();
		window.pagefind = {
			search: () => Promise.resolve({ results: [] }),
			options: () => Promise.resolve(),
		};
		window.__loadPagefind = load;
		expect(await ensurePagefindLoaded()).toBe("ready");
		expect(load).not.toHaveBeenCalled();
	});

	it("reports failed when load flag is set", async () => {
		window.__pagefindLoadFailed = true;
		expect(await ensurePagefindLoaded()).toBe("failed");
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
		expect(await pending).toBe("failed");
	});
});
