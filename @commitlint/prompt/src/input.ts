import load from "@commitlint/load";
import type { LoadOptions } from "@commitlint/types";
import { ExitPromptError } from "@inquirer/core";

import format from "./library/format.js";
import getPrompt from "./library/get-prompt.js";
import settings from "./settings.js";
import type { InputSetting, Result } from "./library/types.js";
import { getHasName, getMaxLength, getRules } from "./library/utils.js";
import InputCustomPrompt, { type InputCustomConfig } from "./inquirer/InputCustomPrompt.js";

export type PromptRunner = (config: InputCustomConfig) => Promise<string>;

/**
 * Get user input by interactive prompt based on
 * conventional-changelog-lint rules.
 * @param options where to load the commitlint config from
 * @param promptRunner prompt implementation to execute each question
 * @return commit message
 */
export async function input(
	options: LoadOptions = {},
	promptRunner: PromptRunner = InputCustomPrompt,
): Promise<string> {
	const { rules } = await load({}, options);
	const parts = ["type", "scope", "subject", "body", "footer"] as const;
	const headerParts = ["type", "scope", "subject"];

	const headerLengthRule = getRules("header", rules).find(getHasName("max-length"));
	const maxLength = getMaxLength(headerLengthRule);

	try {
		const results: Result = {};

		for (const part of parts) {
			const inputSetting: InputSetting = settings[part];
			const inputRules = getRules(part, rules);
			if (headerParts.includes(part) && maxLength < Infinity) {
				inputSetting.header = {
					length: maxLength,
				};
			}
			const question = getPrompt(part, inputRules, inputSetting);
			if (question) {
				results[part] = await promptRunner({
					...question,
					answers: { ...results },
				});
			}
		}

		return format(results);
	} catch (err) {
		if (err instanceof ExitPromptError) {
			throw err;
		}
		console.error(err);
		return "";
	}
}
