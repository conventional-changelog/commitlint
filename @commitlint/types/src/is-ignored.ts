/**
 * Decides whether a commit is ignored.
 *
 * `user` is the commit author as `Name <email>` when the commit was read
 * from git history, and an empty string when the author is not known, for
 * example for a message read from stdin or an edit file.
 */
export type Matcher = (commit: string, user: string) => boolean;

export interface IsIgnoredOptions {
	ignores?: Matcher[];
	defaults?: boolean;
	/** The commit author as `Name <email>`, passed to every matcher. */
	user?: string;
}
