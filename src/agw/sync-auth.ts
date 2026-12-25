import type { AgwBindings } from "./types";

export function verifyAgwSyncRequest(
	request: Request,
	env: AgwBindings,
): boolean {
	const secret = env.AGW_SYNC_SECRET?.trim();
	if (!secret) return false;
	const auth = request.headers.get("Authorization");
	if (auth === `Bearer ${secret}`) return true;
	const header = request.headers.get("X-Agw-Sync-Secret");
	return header === secret;
}