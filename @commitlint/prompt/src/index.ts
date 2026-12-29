import type { LoadOptions } from "@commitlint/types";
import { ExitPromptError } from "@inquirer/core";

import { input } from "./input.js";

type Commit = (input: string) => void;

/**
 * Entry point for commitizen
 * @param _cz inquirer instance passed by commitizen, unused
 * @param commit callback to execute with complete commit message
 * @param options where to load the commitlint config from
 * @return {void}
 */
export function prompter(_cz: unknown, commit: Commit, options?: LoadOptions): void {
	input(options)
		.then((message) => {
			commit(message);
		})
		.catch((err) => {
			if (err instanceof ExitPromptError) {
				process.exitCode = 130;
				return;
			}
			throw err;
		});
}
