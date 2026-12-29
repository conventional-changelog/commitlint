import { readFileSync } from "node:fs";
import path from "node:path";

import { cosmiconfig, type Loader, defaultLoaders } from "cosmiconfig";
import { createJiti, type Jiti } from "jiti";

export interface LoadConfigResult {
	config: unknown;
	filepath: string;
	isEmpty?: boolean;
}

const moduleName = "commitlint";
const searchStrategy = "global";
const scriptExtensions = [".js", ".cjs", ".mjs", ".ts", ".cts", ".mts"];

function isUtf16(filepath: string): boolean {
	const start = readFileSync(filepath).subarray(0, 2).toString("hex");
	return start === "fffe" || start === "feff";
}

export async function loadConfig(
	cwd: string,
	configPath?: string,
): Promise<LoadConfigResult | null> {
	let jiti: Jiti | undefined;
	const tsLoader: Loader = async (filepath) => {
		jiti ??= createJiti("", { interopDefault: true });
		try {
			const result = await jiti.import<{ default?: unknown }>(filepath);
			return result.default || result;
		} catch (error) {
			if (error instanceof Error) {
				error.message = `TypeScriptLoader failed to compile TypeScript:\n${error.message}`;
			}
			throw error;
		}
	};

	const explorer = cosmiconfig(moduleName, {
		searchStrategy,
		searchPlaces: [
			// cosmiconfig overrides default searchPlaces if any new search place is added (For e.g. `*.ts` files),
			// we need to manually merge default searchPlaces from https://github.com/davidtheclark/cosmiconfig#searchplaces
			"package.json",
			"package.yaml",
			`.${moduleName}rc`,
			`.${moduleName}rc.json`,
			`.${moduleName}rc.yaml`,
			`.${moduleName}rc.yml`,
			`.${moduleName}rc.js`,
			`.${moduleName}rc.cjs`,
			`.${moduleName}rc.mjs`,
			`${moduleName}.config.js`,
			`${moduleName}.config.cjs`,
			`${moduleName}.config.mjs`,

			// files supported by TypescriptLoader
			`.${moduleName}rc.ts`,
			`.${moduleName}rc.cts`,
			`.${moduleName}rc.mts`,
			`${moduleName}.config.ts`,
			`${moduleName}.config.cts`,
			`${moduleName}.config.mts`,
		],
		loaders: {
			".ts": tsLoader,
			".cts": tsLoader,
			".mts": tsLoader,
			".cjs": defaultLoaders[".cjs"],
			".js": defaultLoaders[".js"],
		},
	});

	const explicitPath = configPath ? path.resolve(cwd, configPath) : undefined;
	const explore = explicitPath ? explorer.load : explorer.search;
	const searchPath = explicitPath ? explicitPath : cwd;
	const local = await explore(searchPath).catch((error) => {
		if (
			error.filepath &&
			scriptExtensions.includes(path.extname(error.filepath)) &&
			isUtf16(error.filepath)
		) {
			throw new Error(
				`${error.filepath} is saved as UTF-16. Open it in your editor and save it with the encoding UTF-8.`,
				{ cause: error },
			);
		}
		throw error;
	});

	if (local) {
		return local;
	}

	return null;
}
