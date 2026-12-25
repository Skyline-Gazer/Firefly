import manifestJson from "../constants/anime-gateway-manifest.json" with {
	type: "json",
};
import type { AgwManifest } from "./types";

export function loadAgwManifest(): AgwManifest {
	return manifestJson as AgwManifest;
}