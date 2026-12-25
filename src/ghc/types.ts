export type GhcRoute =
	| {
			kind: "repo";
			owner: string;
			repo: string;
	  }
	| {
			kind: "contents";
			owner: string;
			repo: string;
			path: string;
			ref?: string;
			startLine?: number;
			endLine?: number;
	  }
	| {
			kind: "commits";
			owner: string;
			repo: string;
			path: string;
			sha?: string;
	  }
	| {
			kind: "avatar";
			owner: string;
			size: number;
	  };

export type GhcManifestResource = {
	route: GhcRoute;
};

export type GhcManifest = {
	version: 1;
	resources: Record<string, GhcManifestResource>;
};

export type GhcBindings = {
	GITHUB_CACHE?: globalThis.KVNamespace;
	GITHUB_TOKEN?: string;
};
