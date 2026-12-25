export type GhcClientResult<T> =
	| { outcome: "ok"; data: T }
	| { outcome: "denied"; status: number }
	| { outcome: "transient"; status: number }
	| { outcome: "network" }
	| { outcome: "no-runtime" };

export async function fetchGhcResource<T>(
	resourcePath: string,
	init?: { timeoutMs?: number },
): Promise<GhcClientResult<T>> {
	try {
		const response = await fetch(resourcePath, {
			credentials: "same-origin",
			signal: AbortSignal.timeout(init?.timeoutMs ?? 8000),
		});
		const contentType = response.headers.get("Content-Type") ?? "";

		if (response.status === 403) {
			return { outcome: "denied", status: 403 };
		}

		if (response.status === 404) {
			if (!contentType.includes("application/json")) {
				return { outcome: "no-runtime" };
			}
			return { outcome: "denied", status: 404 };
		}

		if (!response.ok) {
			return { outcome: "transient", status: response.status };
		}

		if (!contentType.includes("application/json")) {
			return { outcome: "no-runtime" };
		}

		return { outcome: "ok", data: (await response.json()) as T };
	} catch {
		return { outcome: "network" };
	}
}
