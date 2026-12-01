import { test, expect, vi, afterEach } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RuleConfigSeverity, UserConfig } from "@commitlint/types";

import resolveExtends, { ResolveExtendsContext, resolveFrom } from "./index.js";

const require = createRequire(import.meta.url);

const id = (id: unknown) => id;

test("returns empty object when called without params", async () => {
	const actual = await resolveExtends();
	expect(actual).toEqual({});
});

test("returns an equivalent object as passed in", async () => {
	const expected = { foo: "bar" };
	const actual = await resolveExtends(expected);
	expect(actual).toEqual(expected);
});

test("falls back to global install", async () => {
	const resolveGlobal = vi.fn(() => "@commitlint/foo-bar");
	const dynamicImport = vi.fn(() => ({}));

	const ctx = { resolveGlobal, dynamicImport } as ResolveExtendsContext;

	resolveExtends({ extends: ["@commitlint/foo-bar"] }, ctx);
	expect(ctx.resolveGlobal).toHaveBeenCalledWith("@commitlint/foo-bar");
});

test("fails for missing extends", async () => {
	await expect(() =>
		resolveExtends({ extends: ["@commitlint/foo-bar"] })
	).rejects.toThrow(/Cannot find module "@commitlint\/foo-bar" from/);
});

test("does not resolve missing relative configs from the tool installation", async () => {
	const cwd = scaffoldModule("unrelated", {}, {});
	const dynamicImport = vi.fn(() => ({}));

	await expect(
		resolveExtends({ extends: ["../package.json"] }, {
			cwd,
			dynamicImport,
			resolveGlobal: vi.fn(),
		} as ResolveExtendsContext)
	).rejects.toThrow(/Cannot find module/);

	expect(dynamicImport).not.toHaveBeenCalled();
});

test("does not bypass a caller-supplied config resolver", async () => {
	const dynamicImport = vi.fn(() => ({}));
	const error = Object.assign(new Error("Config denied by custom resolver"), {
		code: "MODULE_NOT_FOUND",
	});

	await expect(
		resolveExtends({ extends: ["@commitlint/config-conventional"] }, {
			resolve: () => {
				throw error;
			},
			dynamicImport,
		} as ResolveExtendsContext)
	).rejects.toBe(error);

	expect(dynamicImport).not.toHaveBeenCalled();
});

test("resolves extends for single config", async () => {
	const input = { extends: "extender-name" };
	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(() => ({})),
	} as ResolveExtendsContext;
	await resolveExtends(input, ctx);

	expect(ctx.dynamicImport).toHaveBeenCalledWith("extender-name");
});

test("uses empty prefix by default", async () => {
	const input = { extends: ["extender-name"] };
	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(() => ({})),
	} as ResolveExtendsContext;
	await resolveExtends(input, ctx);

	expect(ctx.dynamicImport).toHaveBeenCalledWith("extender-name");
});

test("uses prefix as configured", async () => {
	const input = { extends: ["extender-name"] };
	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(() => ({})),
	} as ResolveExtendsContext;

	await resolveExtends(input, {
		...ctx,
		prefix: "prefix",
	});

	expect(ctx.dynamicImport).toHaveBeenCalledWith("prefix-extender-name");
});

test("ignores prefix for scoped extends", async () => {
	const input = { extends: ["@scope/extender-name"] };
	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(() => ({})),
	} as ResolveExtendsContext;

	await resolveExtends(input, {
		...ctx,
		prefix: "prefix",
	});

	expect(ctx.dynamicImport).toHaveBeenCalledWith("@scope/extender-name");
});

test("adds prefix as suffix for scopes only", async () => {
	const input = { extends: ["@scope"] };
	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(() => ({})),
	} as ResolveExtendsContext;

	await resolveExtends(input, {
		...ctx,
		prefix: "prefix",
	});

	expect(ctx.dynamicImport).toHaveBeenCalledWith("@scope/prefix");
});

test("ignores prefix for relative extends", async () => {
	const input = { extends: ["./extender"] };
	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(() => ({})),
	} as ResolveExtendsContext;

	await resolveExtends(input, {
		...ctx,
		prefix: "prefix",
	});

	expect(ctx.dynamicImport).toHaveBeenCalledWith("./extender");
});

test("ignores prefix for absolute extends", async () => {
	const absolutePath = require.resolve("@commitlint/config-angular");
	const input = { extends: [absolutePath] };
	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(() => ({})),
	} as ResolveExtendsContext;

	await resolveExtends(input, {
		...ctx,
		prefix: "prefix",
	});

	expect(ctx.dynamicImport).toHaveBeenCalledWith(absolutePath);
});

test("propagates return value of require function", async () => {
	const input = { extends: ["extender-name"] };
	const propagated = { foo: "bar" };
	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(() => propagated),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);
	expect(actual).toEqual(expect.objectContaining(propagated));
});

test("resolves extends recursively", async () => {
	const input = { extends: ["extender-name"] };

	const dynamicImport = (id: string) => {
		switch (id) {
			case "extender-name":
				return { extends: ["recursive-extender-name"] };
			case "recursive-extender-name":
				return { foo: "bar" };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;
	await resolveExtends(input, ctx);

	expect(ctx.dynamicImport).toHaveBeenCalledWith("extender-name");
	expect(ctx.dynamicImport).toHaveBeenCalledWith("recursive-extender-name");
});

test("uses prefix key recursively", async () => {
	const input = { extends: ["extender-name"] };

	const dynamicImport = (id: string) => {
		switch (id) {
			case "prefix-extender-name":
				return { extends: ["recursive-extender-name"] };
			case "prefix-recursive-extender-name":
				return { foo: "bar" };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	await resolveExtends(input, {
		...ctx,
		prefix: "prefix",
	});

	expect(ctx.dynamicImport).toHaveBeenCalledWith("prefix-extender-name");
	expect(ctx.dynamicImport).toHaveBeenCalledWith(
		"prefix-recursive-extender-name"
	);
});

test("propagates contents recursively", async () => {
	const input = { extends: ["extender-name"] };

	const dynamicImport = (id: string) => {
		switch (id) {
			case "extender-name":
				return { extends: ["recursive-extender-name"], foo: "bar" };
			case "recursive-extender-name":
				return { baz: "bar" };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	const expected = {
		extends: ["extender-name"],
		foo: "bar",
		baz: "bar",
	};

	expect(actual).toEqual(expected);
});

test("propagates contents recursively with overlap", async () => {
	const input: UserConfig = { extends: ["extender-name"] };

	const dynamicImport = (id: string): UserConfig => {
		switch (id) {
			case "extender-name":
				return {
					extends: ["recursive-extender-name"],
					rules: { rule: [RuleConfigSeverity.Warning, "always"] },
				};
			case "recursive-extender-name":
				return { rules: { rule: [RuleConfigSeverity.Error, "never", "four"] } };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	const expected: UserConfig = {
		extends: ["extender-name"],
		rules: {
			rule: [RuleConfigSeverity.Warning, "always"],
		},
	};

	expect(actual).toEqual(expected);
});

test("extends rules from left to right with overlap", async () => {
	const input: UserConfig = { extends: ["left", "right"] };

	const dynamicImport = (id: string): UserConfig => {
		switch (id) {
			case "left":
				return { rules: { a: [RuleConfigSeverity.Disabled, "never", true] } };
			case "right":
				return {
					rules: {
						a: [RuleConfigSeverity.Disabled, "never", false],
						b: [RuleConfigSeverity.Disabled, "never", true],
					},
				};
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	const expected: UserConfig = {
		extends: ["left", "right"],
		rules: {
			a: [RuleConfigSeverity.Disabled, "never", false],
			b: [RuleConfigSeverity.Disabled, "never", true],
		},
	};

	expect(actual).toEqual(expected);
});

test("extending contents should take precedence", async () => {
	const input = { extends: ["extender-name"], zero: "root" };

	const dynamicImport = (id: string) => {
		switch (id) {
			case "extender-name":
				return { extends: ["recursive-extender-name"], zero: id, one: id };
			case "recursive-extender-name":
				return {
					extends: ["second-recursive-extender-name"],
					zero: id,
					one: id,
					two: id,
				};
			case "second-recursive-extender-name":
				return { zero: id, one: id, two: id, three: id };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	const expected = {
		extends: ["extender-name"],
		zero: "root",
		one: "extender-name",
		two: "recursive-extender-name",
		three: "second-recursive-extender-name",
	};

	expect(actual).toEqual(expected);
});

test("should fall back to conventional-changelog-lint-config prefix", async () => {
	const input = { extends: ["extender-name"] };

	const resolve = (id: string) => {
		if (id === "conventional-changelog-lint-config-extender-name") {
			return "conventional-changelog-lint-config-extender-name";
		}
		throw new Error(`Could not find module "*${id}"`);
	};

	const dynamicImport = (id: string) => {
		switch (id) {
			case "conventional-changelog-lint-config-extender-name":
				return { rules: { fallback: true } };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: vi.fn(resolve),
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, {
		...ctx,
		prefix: "prefix",
	});

	expect(actual).toEqual({
		extends: ["extender-name"],
		rules: {
			fallback: true,
		},
	});
});

test("plugins should be merged correctly", async () => {
	const input = { extends: ["extender-name"], zero: "root" };

	const dynamicImport = (id: string) => {
		switch (id) {
			case "extender-name":
				return { extends: ["recursive-extender-name"], plugins: ["test"] };
			case "recursive-extender-name":
				return {
					extends: ["second-recursive-extender-name"],
					plugins: ["test2"],
				};
			case "second-recursive-extender-name":
				return { plugins: ["test3"] };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	const expected = {
		extends: ["extender-name"],
		plugins: ["test3", "test2", "test"],
		zero: "root",
	};

	expect(actual).toEqual(expected);
});

test("rules should be merged correctly", async () => {
	const input: UserConfig = {
		extends: ["extender-name"],
		rules: { test1: [RuleConfigSeverity.Warning, "never", "base"] },
	};

	const dynamicImport = (id: string): UserConfig => {
		switch (id) {
			case "extender-name":
				return {
					extends: ["recursive-extender-name"],
					rules: { test2: [RuleConfigSeverity.Error, "never", id] },
				};
			case "recursive-extender-name":
				return {
					extends: ["second-recursive-extender-name"],
					rules: { test1: [RuleConfigSeverity.Disabled, "never", id] },
				};
			case "second-recursive-extender-name":
				return { rules: { test2: [RuleConfigSeverity.Warning, "never", id] } };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	const expected: UserConfig = {
		extends: ["extender-name"],
		rules: {
			test1: [RuleConfigSeverity.Warning, "never", "base"],
			test2: [RuleConfigSeverity.Error, "never", "extender-name"],
		},
	};

	expect(actual).toEqual(expected);
});

// https://github.com/conventional-changelog/commitlint/issues/327
test("parserPreset should resolve correctly in extended configuration", async () => {
	const input = { extends: ["extender-name"], zero: "root" };

	const dynamicImport = (id: string) => {
		switch (id) {
			case "extender-name":
				return {
					extends: ["recursive-extender-name"],
					parserPreset: {
						parserOpts: {
							issuePrefixes: ["#", "!", "&", "no-references"],
							referenceActions: null,
						},
					},
				};
			case "recursive-extender-name":
				return { parserPreset: { parserOpts: { issuePrefixes: ["#", "!"] } } };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	const expected = {
		extends: ["extender-name"],
		parserPreset: {
			parserOpts: {
				issuePrefixes: ["#", "!", "&", "no-references"],
				referenceActions: null,
			},
		},
		zero: "root",
	};

	expect(actual).toEqual(expected);
});

test("parserPreset should be merged correctly", async () => {
	const input = { extends: ["extender-name"], zero: "root" };

	const dynamicImport = (id: string) => {
		switch (id) {
			case "extender-name":
				return {
					extends: ["recursive-extender-name"],
					parserPreset: {
						parserOpts: {
							referenceActions: null,
						},
					},
				};
			case "recursive-extender-name":
				return { parserPreset: { parserOpts: { issuePrefixes: ["#", "!"] } } };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	const expected = {
		extends: ["extender-name"],
		parserPreset: {
			parserOpts: {
				issuePrefixes: ["#", "!"],
				referenceActions: null,
			},
		},
		zero: "root",
	};

	expect(actual).toEqual(expected);
});

// https://github.com/conventional-changelog/commitlint/issues/4640
// Verifies that mergeWith deep-merges parserPreset objects so that a
// user's partial override (issuePrefixes) coexists with the extended
// config's properties (headerPattern, headerCorrespondence).
// The full string-to-object resolution path is covered by the
// integration test in @commitlint/load ("partial user parserPreset
// merges with extended string parserPreset").
test("user partial parserPreset should merge with extended parserPreset", async () => {
	const input = {
		extends: ["extender-name"],
		parserPreset: {
			parserOpts: {
				issuePrefixes: ["PROJ-"],
			},
		},
	};

	const dynamicImport = (id: string) => {
		switch (id) {
			case "extender-name":
				return {
					parserPreset: {
						parserOpts: {
							headerPattern: /^(\w*)(?:\((.*)\))?!?: (.*)$/,
							headerCorrespondence: ["type", "scope", "subject"],
						},
					},
				};
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	expect(actual.parserPreset).toEqual({
		parserOpts: {
			headerPattern: /^(\w*)(?:\((.*)\))?!?: (.*)$/,
			headerCorrespondence: ["type", "scope", "subject"],
			issuePrefixes: ["PROJ-"],
		},
	});
});

test("should correctly merge nested configs", async () => {
	const input = { extends: ["extender-1"] };

	const dynamicImport = (id: string) => {
		switch (id) {
			case "extender-1":
				return { extends: ["extender-3", "extender-2"] };
			case "extender-2":
				return { extends: ["extender-4"] };
			case "extender-3":
				return { rules: { test: [RuleConfigSeverity.Warning, "never", 3] } };
			case "extender-4":
				return {
					extends: ["extender-5", "extender-6"],
					rules: { test: [RuleConfigSeverity.Warning, "never", 4] },
				};
			case "extender-5":
				return { rules: { test: [RuleConfigSeverity.Warning, "never", 5] } };
			case "extender-6":
				return { rules: { test: [RuleConfigSeverity.Warning, "never", 6] } };
			default:
				return {};
		}
	};

	const ctx = {
		resolve: id,
		dynamicImport: vi.fn(dynamicImport),
	} as ResolveExtendsContext;

	const actual = await resolveExtends(input, ctx);

	const expected = {
		extends: ["extender-1"],
		rules: {
			test: [RuleConfigSeverity.Warning, "never", 4],
		},
	};

	expect(actual).toEqual(expected);
});

const scaffoldedRoots: string[] = [];

afterEach(() => {
	for (const root of scaffoldedRoots.splice(0)) {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

// Create a throwaway `<root>/node_modules/<pkg>` layout and return <root>.
const scaffoldModule = (
	pkg: string,
	manifest: Record<string, unknown>,
	files: Record<string, string>
): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "resolve-from-"));
	scaffoldedRoots.push(root);
	const pkgDir = path.join(root, "node_modules", pkg);
	fs.mkdirSync(pkgDir, { recursive: true });
	fs.writeFileSync(path.join(pkgDir, "package.json"), JSON.stringify(manifest));
	for (const [relative, content] of Object.entries(files)) {
		const file = path.join(pkgDir, relative);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, content);
	}
	return root;
};

const scaffoldPnpModule = (
	pkg: string,
	manifest: Record<string, unknown>,
	files: Record<string, string>
): { root: string; pkgDir: string } => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "resolve-from-pnp-"));
	scaffoldedRoots.push(root);
	const pkgDir = path.join(root, ".yarn", "cache", pkg, "node_modules", pkg);
	fs.mkdirSync(pkgDir, { recursive: true });
	fs.writeFileSync(path.join(pkgDir, "package.json"), JSON.stringify(manifest));
	for (const [relative, content] of Object.entries(files)) {
		const file = path.join(pkgDir, relative);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, content);
	}

	const pnpApiDir = path.join(root, "node_modules", "pnpapi");
	fs.mkdirSync(pnpApiDir, { recursive: true });
	fs.writeFileSync(
		path.join(pnpApiDir, "index.js"),
		`module.exports.resolveToUnqualified = (request, issuer, options) => request === ${JSON.stringify(
			pkg
		)} && issuer === ${JSON.stringify(
			path.join(root, "noop.js")
		)} && options.considerBuiltins === false ? ${JSON.stringify(
			pkgDir
		)} : undefined;`
	);

	return { root, pkgDir };
};

// CommonJS resolvers cannot read an `exports` map that only declares the `import`
// condition (no require/default/main), so resolveFrom must fall back to reading the
// manifest itself. See conventional-changelog-angular@>=9 / conventionalcommits@>=10.
test("resolveFrom resolves a pure-ESM package exposing only the import condition", () => {
	const root = scaffoldModule(
		"esm-only-preset",
		{
			name: "esm-only-preset",
			type: "module",
			exports: { types: "./index.d.ts", import: "./index.js" },
		},
		{ "index.js": "export default {};" }
	);

	expect(resolveFrom("esm-only-preset", root)).toBe(
		path.join(root, "node_modules", "esm-only-preset", "index.js")
	);
});

test("resolveFrom does not load pnpapi outside Plug'n'Play", () => {
	const pkg = "pnp-esm-only-preset";
	const { root } = scaffoldPnpModule(
		pkg,
		{
			name: pkg,
			type: "module",
			exports: { types: "./index.d.ts", import: "./index.js" },
		},
		{ "index.js": "export default {};" }
	);

	const descriptor = Object.getOwnPropertyDescriptor(process.versions, "pnp");
	Reflect.deleteProperty(process.versions, "pnp");
	try {
		expect(() => resolveFrom(pkg, root)).toThrow(/Cannot find module/);
	} finally {
		if (descriptor) {
			Object.defineProperty(process.versions, "pnp", descriptor);
		}
	}
});

test("resolveFrom resolves a pure-ESM package through Yarn Plug'n'Play", () => {
	const pkg = "pnp-esm-only-preset";
	const { root, pkgDir } = scaffoldPnpModule(
		pkg,
		{
			name: pkg,
			type: "module",
			exports: { types: "./index.d.ts", import: "./index.js" },
		},
		{ "index.js": "export default {};" }
	);

	const descriptor = Object.getOwnPropertyDescriptor(process.versions, "pnp");
	Object.defineProperty(process.versions, "pnp", {
		configurable: true,
		value: "3",
	});
	try {
		expect(resolveFrom(pkg, root)).toBe(path.join(pkgDir, "index.js"));
	} finally {
		if (descriptor) {
			Object.defineProperty(process.versions, "pnp", descriptor);
		} else {
			Reflect.deleteProperty(process.versions, "pnp");
		}
	}
});

test("resolveFrom resolves a subpath of a pure-ESM package", () => {
	const root = scaffoldModule(
		"esm-only-preset",
		{
			name: "esm-only-preset",
			type: "module",
			exports: { import: "./index.js" },
		},
		{ "index.js": "export default {};", "feature.js": "export default {};" }
	);

	expect(resolveFrom("esm-only-preset/feature", root)).toBe(
		path.join(root, "node_modules", "esm-only-preset", "feature.js")
	);
});

test("resolveFrom resolves a subpath declared in the exports map of a pure-ESM package", () => {
	const root = scaffoldModule(
		"esm-only-subpath-preset",
		{
			name: "esm-only-subpath-preset",
			type: "module",
			exports: {
				".": { import: "./dist/index.js" },
				"./strict": { import: "./dist/strict.js" },
			},
		},
		{
			"dist/index.js": "export default {};",
			"dist/strict.js": "export default {};",
		}
	);

	expect(resolveFrom("esm-only-subpath-preset/strict", root)).toBe(
		path.join(
			root,
			"node_modules",
			"esm-only-subpath-preset",
			"dist",
			"strict.js"
		)
	);
});

test("resolveFrom resolves a subpath whose exports entry is a fallback array", () => {
	const root = scaffoldModule(
		"esm-only-array-subpath-preset",
		{
			name: "esm-only-array-subpath-preset",
			type: "module",
			exports: {
				".": { import: "./dist/index.js" },
				"./strict": [{ import: "./dist/strict.js" }],
			},
		},
		{
			"dist/index.js": "export default {};",
			"dist/strict.js": "export default {};",
		}
	);

	expect(resolveFrom("esm-only-array-subpath-preset/strict", root)).toBe(
		path.join(
			root,
			"node_modules",
			"esm-only-array-subpath-preset",
			"dist",
			"strict.js"
		)
	);
});

test("resolveFrom does not load the root entry for a null subpath export", () => {
	const root = scaffoldModule(
		"esm-only-null-subpath-preset",
		{
			name: "esm-only-null-subpath-preset",
			type: "module",
			exports: {
				".": { import: "./index.js" },
				"./strict": null,
			},
		},
		{ "index.js": "export default {};", "strict.js": "export default {};" }
	);

	expect(resolveFrom("esm-only-null-subpath-preset/strict", root)).toBe(
		path.join(root, "node_modules", "esm-only-null-subpath-preset", "strict.js")
	);
});

test("resolveFrom falls back to main when the exports map has no runtime condition", () => {
	const root = scaffoldModule(
		"types-only-preset",
		{
			name: "types-only-preset",
			exports: { types: "./index.d.ts" },
			main: "./main.js",
		},
		{ "main.js": "module.exports = {};" }
	);

	expect(resolveFrom("types-only-preset", root)).toBe(
		path.join(root, "node_modules", "types-only-preset", "main.js")
	);
});
