/// <reference types="astro/client" />
/// <reference path="../.astro/types.d.ts" />

declare global {
	interface CloudflareEnv {
		GITHUB_CACHE?: KVNamespace;
		GITHUB_TOKEN?: string;
	}

	type PagesFunction<
		Env = CloudflareEnv,
		Params extends string = string,
		Data extends Record<string, unknown> = Record<string, unknown>,
	> = (context: {
		request: Request;
		functionPath: string;
		params: Record<Params, string | string[]>;
		env: Env;
		waitUntil: (promise: Promise<unknown>) => void;
		next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
		data: Data;
	}) => Response | Promise<Response>;
	interface KVNamespace {
		get(
			key: string,
			type?: "text" | "json" | "arrayBuffer" | "stream",
		): Promise<string | unknown | ArrayBuffer | ReadableStream | null>;
		put(
			key: string,
			value: string,
			options?: { expirationTtl?: number },
		): Promise<void>;
		delete(key: string): Promise<void>;
	}

	interface ExecutionContext {
		waitUntil(promise: Promise<unknown>): void;
		passThroughOnException(): void;
	}

	interface CacheStorage {
		readonly default: Cache;
	}

	interface ImportMetaEnv {
		// 视图设置面板总开关，可在部署平台配置（true / 1 / on / yes 开启）
		readonly PUBLIC_DISPLAY_SETTINGS?: string;
	}

	interface ITOCManager {
		init: () => void;
		render: () => void;
		attach: () => void;
		cleanup: () => void;
	}

	interface Window {
		SidebarTOC: {
			manager: ITOCManager | null;
		};
		FloatingTOC: {
			btn: HTMLElement | null;
			panel: HTMLElement | null;
			manager: ITOCManager | null;
			isPostPage: () => boolean;
		};
		toggleFloatingTOC: () => void;
		tocInternalNavigation: boolean;
		ImmersiveReading: {
			btn: HTMLElement | null;
			tocBtn: HTMLElement | null;
			toc: HTMLElement | null;
			manager: ITOCManager | null;
			prevScroll: number;
			isImmersive: boolean;
		};
		toggleImmersiveReading: () => void;
		enterImmersiveReading: () => void;
		exitImmersiveReading: () => void;
		toggleImmersiveTOC: () => void;
		__immersiveReadingInit?: boolean;
		// swup is defined in global.d.ts
		closeAnnouncement: () => void;
		semifullScrollHandler?: (() => void) | undefined;
		initSemifullScrollDetection?: () => void;
	}
}

export {};
