import { parseArgs } from "node:util";

import { getHistoryCommits, type HistoryCommitsOptions } from "./get-history-commits.js";
import { getEditCommit } from "./get-edit-commit.js";

import { x } from "tinyexec";

interface GetCommitMessageOptions {
	cwd?: string;
	from?: string;
	fromLastTag?: boolean;
	to?: string;
	last?: boolean;
	edit?: boolean | string;
	gitLogArgs?: string;
	path?: string | string[];
}

function normalizePaths(path?: string | string[]): string[] | undefined {
	if (path === undefined) {
		return undefined;
	}
	const paths = (Array.isArray(path) ? path : [path]).filter(
		(value): value is string => typeof value === "string" && value !== "",
	);
	return paths.length > 0 ? paths : undefined;
}

function tokenizeGitLogArgs(input: string): string[] {
	const args: string[] = [];
	let current = "";
	let quote: '"' | "'" | undefined;
	let escaped = false;
	let hasContent = false;

	for (const character of input) {
		if (escaped) {
			current += character;
			escaped = false;
			hasContent = true;
			continue;
		}

		if (character === "\\" && quote !== "'") {
			escaped = true;
			hasContent = true;
			continue;
		}

		if (quote) {
			if (character === quote) {
				quote = undefined;
			} else {
				current += character;
			}
			hasContent = true;
			continue;
		}

		if (character === '"' || character === "'") {
			quote = character;
			hasContent = true;
			continue;
		}

		if (/\s/.test(character)) {
			if (hasContent) {
				args.push(current);
				current = "";
				hasContent = false;
			}
			continue;
		}

		current += character;
		hasContent = true;
	}

	if (escaped) {
		current += "\\";
	}
	if (quote) {
		throw new TypeError("Unterminated quote in gitLogArgs");
	}
	if (hasContent) {
		args.push(current);
	}

	return args;
}

// Get commit messages
export default async function getCommitMessages(
	settings: GetCommitMessageOptions,
): Promise<string[]> {
	const { cwd, fromLastTag, to, last, edit, gitLogArgs, path } = settings;
	let from = settings.from;

	if (edit) {
		return getEditCommit(cwd, edit);
	}

	const normalizedPaths = normalizePaths(path);

	if (last) {
		const args = ["log", "-1", "--pretty=format:%B"];
		if (normalizedPaths) {
			args.push("--", ...normalizedPaths);
		}
		const gitCommandResult = await x("git", args, {
			nodeOptions: { cwd },
		});
		if (normalizedPaths) {
			if (gitCommandResult.exitCode !== 0) {
				throw new Error(gitCommandResult.stderr.trim() || "Process exited with non-zero code");
			}
			if (gitCommandResult.stdout === "") {
				return [];
			}
		}
		// Keep the message as committed apart from the final newline.
		let output = gitCommandResult.stdout.replace(/\r?\n$/, "");
		// strip output of extra quotation marks ("")
		if (output[0] == '"' && output[output.length - 1] == '"') output = output.slice(1, -1);
		return [output];
	}

	if (!from && fromLastTag) {
		const output = await x(
			"git",
			["describe", "--abbrev=40", "--always", "--first-parent", "--long", "--tags"],
			{ nodeOptions: { cwd } },
		);
		const stdout = output.stdout.trim();

		if (stdout.length === 40) {
			// Hash only means no last tag. Use that as the from ref which
			// results in a no-op.
			from = stdout;
		} else {
			// Description will be in the format: <tag>-<count>-g<hash>
			// Example: v3.2.0-11-g9057371a52adaae5180d93fe4d0bb808d874b9fb
			// Minus zero based (1), dash (1), "g" prefix (1), hash (40) = -43
			const tagSlice = stdout.lastIndexOf("-", stdout.length - 43);

			from = stdout.slice(0, tagSlice);
		}
	}

	// Verify the two refs share a merge-base before handing off the range
	// walk to the git client. In a shallow clone the common ancestor may
	// be missing, in which case `git log from..to` silently returns only
	// the commits that happen to be present, hiding invalid commits in the
	// unfetched portion of history.
	if (from) {
		// `to` is left undefined here when no --to was given; the git client
		// defaults it to HEAD, so we mirror that for the merge-base check.
		const effectiveTo = to ?? "HEAD";
		const mergeBase = await x("git", ["merge-base", from, effectiveTo], {
			nodeOptions: { cwd },
		});
		if (mergeBase.exitCode === 1) {
			throw new Error(
				`Cannot find merge-base between '${from}' and '${effectiveTo}'. ` +
					`This typically indicates incomplete git history (e.g., a shallow clone). ` +
					`Consider fetching more history.`,
			);
		}
	}

	let gitOptions: HistoryCommitsOptions = {
		from,
		to,
		...(normalizedPaths ? { path: normalizedPaths } : {}),
	};
	if (gitLogArgs) {
		const { values, positionals } = parseArgs({
			args: tokenizeGitLogArgs(gitLogArgs),
			options: {
				since: { type: "string" },
				skip: { type: "string" },
			},
			strict: false,
			allowPositionals: true,
		});
		const { since, skip, ...otherValues } = values as {
			since?: string;
			skip?: string;
			[key: string]: unknown;
		};
		gitOptions = {
			...otherValues,
			since,
			skip,
			_: positionals,
			from,
			to,
			...(normalizedPaths ? { path: normalizedPaths } : {}),
		};
	}

	return getHistoryCommits(gitOptions, { cwd });
}
