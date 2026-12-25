import { describe, expect, it } from "vitest";
import {
	isAnimeGatewayEnabled,
	resolveBangumiApiBase,
	resolveMalApiBase,
} from "./anime-gateway-url";

describe("anime-gateway-url", () => {
	it("uses upstream by default (gateway disabled in default siteConfig)", () => {
		expect(isAnimeGatewayEnabled()).toBe(false);
		const base = resolveBangumiApiBase("dynamic");
		expect(base).toMatch(/^https:\/\//);
		expect(resolveMalApiBase()).toMatch(/^https:\/\//);
	});
});