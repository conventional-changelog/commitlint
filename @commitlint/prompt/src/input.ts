import load from "@commitlint/load";
import type { LoadOptions } from "@commitlint/types";
import type { DistinctQuestion, PromptModule } from "inquirer";

import format from "./library/format.js";
import getPrompt from "./library/get-prompt.js";
import settings from "./settings.js";
import type { InputSetting, Result } from "./library/types.js";
import { getHasName, getMaxLength, getRules } from "./library/utils.js";
import InputCustomPrompt from "./inquirer/InputCustomPrompt.js";

/**
 * Get user input by interactive prompt based on
 * conventional-changelog-lint rules.
 * @param prompter
 * @param options where to load the commitlint config from
 * @return commit message
 */
export async function input(prompter: PromptModule, options: LoadOptions = {}): Promise<string> {
	const { rules } = await load({}, options);
	const parts = ["type", "scope", "subject", "body", "footer"] as const;
	const headerParts = ["type", "scope", "subject"];

	const headerLengthRule = getRules("header", rules).find(getHasName("max-length"));
	const maxLength = getMaxLength(headerLengthRule);

	try {
		const questions: DistinctQuestion<Result>[] = [];
		prompter.registerPrompt("input-custom", InputCustomPrompt);

		for (const input of parts) {
			// Settings are module-level defaults. Copy each part before applying
			// per-call header limits so a later input() call cannot inherit the
			// previous call's configuration.
			const inputSetting: InputSetting = { ...settings[input] };
			const inputRules = getRules(input, rules);
			if (headerParts.includes(input) && maxLength < Infinity) {
				inputSetting.header = {
					length: maxLength,
				};
			}
			const question = getPrompt(input, inputRules, inputSetting);
			if (question) {
				questions.push(question);
			}
		}

		const results = await prompter<Result>(questions);
		return format(results);
	} catch (err) {
		console.error(err);
		return "";
	}
}
