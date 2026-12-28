import { test, expect } from "vitest";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fix, git } from "@commitlint/test";
import { x } from "tinyexec";

const require = createRequire(import.meta.url);

const bin = require.resolve("./cli.js");

const cli = (args, options) => {
	return (input = "") => {
		const result = x(bin, args, {
			nodeOptions: {
				cwd: options.cwd,
				env: options.env,
			},
		});

		result.process.stdin.write(input);
		result.process.stdin.end();

		return result;
	};
};

test("should print warning if stage is empty", async () => {
	const cwd = await git.bootstrap();
	const actual = await cli([], { cwd })("foo: bar");
	expect(actual.stdout).toContain("Nothing to commit.");
	expect(actual.stderr).toBe("");
}, 10000);

const stage = async (cwd) => {
	await fs.writeFile(path.join(cwd, "file.txt"), "content");
	await x("git", ["add", "file.txt"], { nodeOptions: { cwd } });
};

test.each(["--config", "-g"])(
	"should show the resolved path of a missing %s file",
	async (flag) => {
		const cwd = await git.bootstrap();
		await stage(cwd);
		const actual = await cli([flag, "missing.config.js"], { cwd })();
		expect(actual.stderr).toContain(path.join(cwd, "missing.config.js"));
	},
	10000,
);

test("should apply the rules of the config file given via --config", async () => {
	const cwd = await git.bootstrap();
	await stage(cwd);
	// Not one of the places a config is searched in by default.
	await fs.mkdir(path.join(cwd, "config"));
	await fs.writeFile(
		path.join(cwd, "config", "custom.config.mjs"),
		`export default { rules: { "type-enum": [2, "always", ["alpha", "beta"]] } };`,
	);
	const actual = await cli(["--config", "config/custom.config.mjs"], { cwd })("wrong\n");
	expect(actual.stdout).toContain("must be one of alpha, beta");
}, 10000);

test("should show the git error instead of an empty stage when git diff fails", async () => {
	const cwd = await fix.bootstrap();
	// A .git file that points nowhere makes every git command fail
	await fs.writeFile(path.join(cwd, ".git"), "gitdir: ./missing\n");
	const actual = await cli([], { cwd })();
	expect(actual.stdout).not.toContain("Nothing to commit.");
	expect(actual.stderr).toContain("fatal:");
	expect(actual.exitCode).toBe(1);
}, 10000);

// Types each answer once its question ("? type:") shows up
const answer = (result, answers) => {
	let output = "";
	result.process.stdout.on("data", (chunk) => {
		output += chunk.toString();
		const [next] = answers;
		if (next && output.includes(next.prompt)) {
			answers.shift();
			output = "";
			result.process.stdin.write(`${next.value}\n`);
		}
	});
};

test("should exit with the exit code of a failed git commit", async () => {
	const cwd = await git.bootstrap();
	await stage(cwd);
	// Leave only the type and subject questions
	await fs.writeFile(
		path.join(cwd, "commitlint.config.mjs"),
		`export default { rules: { "scope-empty": [2, "always"], "body-empty": [2, "always"], "footer-empty": [2, "always"] } };`,
	);
	// git commit fails while another git process holds the index lock
	await fs.writeFile(path.join(cwd, ".git", "index.lock"), "");

	// With `stdio` set, tinyexec keeps stdin open for the answers
	const result = x(bin, [], { nodeOptions: { cwd, stdio: "pipe" } });
	answer(result, [
		{ prompt: "? type:", value: "feat" },
		{ prompt: "? subject:", value: "add a feature" },
	]);
	const actual = await result;
	expect(actual.stderr).toContain("index.lock");
	expect(actual.exitCode).toBe(128);
}, 10000);

test("should commit and exit 0 when git commit succeeds", async () => {
	const cwd = await git.bootstrap();
	await stage(cwd);
	// Leave only the type and subject questions
	await fs.writeFile(
		path.join(cwd, "commitlint.config.mjs"),
		`export default { rules: { "scope-empty": [2, "always"], "body-empty": [2, "always"], "footer-empty": [2, "always"] } };`,
	);

	// With `stdio` set, tinyexec keeps stdin open for the answers
	const result = x(bin, [], { nodeOptions: { cwd, stdio: "pipe" } });
	answer(result, [
		{ prompt: "? type:", value: "feat" },
		{ prompt: "? subject:", value: "add a feature" },
	]);
	const actual = await result;
	expect(actual.exitCode).toBe(0);
	const log = await x("git", ["log", "-1", "--format=%s"], { nodeOptions: { cwd } });
	expect(log.stdout.trim()).toBe("feat: add a feature");
}, 10000);

test("should exit 130 without committing when stdin closes before the first answer", async () => {
	const cwd = await git.bootstrap();
	await stage(cwd);
	const before = await x("git", ["rev-list", "--count", "HEAD"], { nodeOptions: { cwd } });
	const actual = await cli([], { cwd })("");
	const after = await x("git", ["rev-list", "--count", "HEAD"], { nodeOptions: { cwd } });
	expect(actual.exitCode).toBe(130);
	expect(after.stdout.trim()).toBe(before.stdout.trim());
}, 10000);
