import { parseArgs } from "node:util";

import {
	authorFormat,
	getHistoryCommits,
	splitAuthor,
	type HistoryCommitsOptions,
	type ReadCommit,
} from "./get-history-commits.js";

import { getEditCommit } from "./get-edit-commit.js";

import { x } from "tinyexec";

export type { ReadCommit };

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

// parseArgs gives `true` for an option that is missing its value
function optionValue(name: string, value: string | boolean | undefined): string | undefined {
	if (typeof value === "boolean") {
		throw new TypeError(`--${name} in gitLogArgs needs a value`);
	}
	return value;
}

// Get commit messages
export default async function getCommitMessages(
	settings: GetCommitMessageOptions,
): Promise<string[]> {
	const commits = await readCommits(settings);
	return commits.map((commit) => commit.message);
}

// Get commits with their authors, for callers that need to know who wrote
// each commit, for example to ignore commits from certain users.
export async function readCommits(settings: GetCommitMessageOptions): Promise<ReadCommit[]> {
	const { cwd, fromLastTag, to, last, edit, gitLogArgs, path } = settings;
	let from = settings.from;

	if (edit) {
		// An edit file holds a message that has not been committed yet, so
		// there is no author to report.
		const messages = await getEditCommit(cwd, edit);
		return messages.map((message) => ({ message, user: "" }));
	}

	const normalizedPaths = normalizePaths(path);

	if (last) {
		const args = ["log", "-1", `--pretty=format:${authorFormat}`];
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
		if (gitCommandResult.stdout === "") {
			return [{ message: "", user: "" }];
		}
		const { message, user } = splitAuthor(gitCommandResult.stdout);
		// Keep the message as committed apart from the final newline.
		let output = message.replace(/\r?\n$/, "");
		// strip output of extra quotation marks ("")
		if (output[0] == '"' && output[output.length - 1] == '"') output = output.slice(1, -1);
		return [{ message: output, user }];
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
			// Drop the empty tokens of repeated spaces, which an option would read as its value
			args: gitLogArgs.split(" ").filter((arg) => arg !== ""),
			// The options that take a value, so `--skip 2` reads like `--skip=2`
			options: {
				since: { type: "string" },
				skip: { type: "string" },
			},
			strict: false,
		});
		gitOptions = {
			...values,
			_: positionals,
			from,
			to,
			...(normalizedPaths ? { path: normalizedPaths } : {}),
			since: optionValue("since", values.since),
			skip: optionValue("skip", values.skip),
		};
	}

	return getHistoryCommits(gitOptions, { cwd });
}
