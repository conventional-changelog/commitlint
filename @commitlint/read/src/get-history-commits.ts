import { GitClient, type GitLogParams } from "@conventional-changelog/git-client";

export type HistoryCommitsOptions = GitLogParams & Record<string, unknown>;

export interface ReadCommit {
	/** The commit message, exactly as `read` returns it. */
	message: string;
	/**
	 * The commit author as `Name <email>`, or an empty string when the
	 * author is not known, for example for an edit file.
	 */
	user: string;
}

// The author goes on its own first line, ahead of the raw message. Git
// author names and emails cannot contain a newline, so the first newline
// always separates the author from the message, and the message keeps the
// exact shape it had when only `%B` was read.
export const authorFormat = "%an <%ae>%n%B";

export function splitAuthor(raw: string): ReadCommit {
	const separator = raw.indexOf("\n");
	if (separator === -1) {
		return { message: raw, user: "" };
	}
	return {
		user: raw.slice(0, separator),
		message: raw.slice(separator + 1),
	};
}

// Get commits from history, with their authors
export async function getHistoryCommits(
	options: HistoryCommitsOptions,
	opts: { cwd?: string } = {},
): Promise<ReadCommit[]> {
	// Note: @conventional-changelog/git-client doesn't support arbitrary git
	// log arguments. We extract and handle 'skip' manually here to preserve
	// backward compatibility. Other arbitrary arguments passed via gitLogArgs
	// may be silently ignored.
	const { skip: skipRaw, ...gitOptions } = options;

	let skipNum = 0;
	if (skipRaw !== undefined) {
		skipNum = Number(skipRaw);
		if (!Number.isInteger(skipNum) || skipNum < 0) {
			throw new TypeError(`Invalid skip value: ${skipRaw}`);
		}
	}

	const client = new GitClient(opts.cwd ?? process.cwd());

	const data: ReadCommit[] = [];
	// The format is ours to set, since the author line is parsed back out
	// of every chunk below.
	for await (const commit of client.getRawCommits({ ...gitOptions, format: authorFormat })) {
		if (skipNum > 0) {
			skipNum--;
			continue;
		}
		data.push(splitAuthor(commit));
	}
	return data;
}
