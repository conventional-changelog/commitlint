import { toCase } from "@commitlint/ensure";
import rules from "@commitlint/rules";
import type { RuleConfigSeverity, SyncRule, TargetCaseType } from "@commitlint/types";

import type { RuleEntry } from "./types.js";
import { getRulePrefix, ruleIsActive, ruleIsNotApplicable } from "./utils.js";

// The case rules ignore quoted text, so it can hold proper names.
// Keep in sync with `case` in `@commitlint/ensure`.
const quotedText = /(`.*?`|".*?"|(?<![\p{L}\p{M}\p{N}])'.*?'(?![\p{L}\p{M}\p{N}]))/u;

type CaseRule = [string, Readonly<[RuleConfigSeverity, "always", TargetCaseType]>];

/**
 * Check if a rule enforces a single case, as opposed to a list or `{ cases, delimiters }`
 */
function enforcesSingleCase(rule?: RuleEntry): rule is CaseRule {
	return (
		rule !== undefined &&
		ruleIsActive(rule) &&
		!ruleIsNotApplicable(rule) &&
		typeof rule[1][2] !== "object"
	);
}

function isAccepted([name, [, when, target]]: CaseRule, input: string): boolean {
	const check = rules[name as keyof typeof rules] as SyncRule<TargetCaseType>;
	const part = getRulePrefix(name) as string;
	return check({ [part]: input } as unknown as Parameters<typeof check>[0], when, target)[0];
}

/**
 * Convert text without losing characters
 * @return the converted text, or the unchanged input if the case would drop or merge characters
 */
function convert(input: string, target: TargetCaseType): string {
	// Splitting on a capturing group puts the quoted parts at odd indexes.
	const parts = input.split(quotedText);

	switch (target) {
		case "lower-case":
		case "lowercase":
		case "lowerCase":
		case "upper-case":
		case "uppercase":
			return parts.map((part, i) => (i % 2 ? part : toCase(part, target))).join("");
		case "sentence-case":
		case "sentencecase": {
			const first = parts.findIndex((part, i) => i % 2 === 0 && part.trim() !== "");
			return parts
				.map((part, i) =>
					i === first ? part.replace(/\S.*/su, (text) => toCase(text, target)) : part,
				)
				.join("");
		}
		case "camel-case":
		case "kebab-case":
		case "snake-case":
		case "pascal-case":
		case "start-case":
			return input;
		default:
			// Reports the unknown case.
			return toCase(input, target);
	}
}

/**
 * Get forced case for rule
 * @param rule to parse
 * @return transform function applying the enforced case to text the rule rejects
 */
export default function getForcedCaseFn(rule?: RuleEntry): (input: string) => string {
	if (!enforcesSingleCase(rule)) {
		return (input) => input;
	}

	return (input) => (isAccepted(rule, input) ? input : convert(input, rule[1][2]));
}

/**
 * Describe why a case rule rejects the input
 * @return the problem, or undefined if the rule accepts the input
 */
export function getCaseError(rule: RuleEntry | undefined, input: string): string | undefined {
	if (!enforcesSingleCase(rule) || isAccepted(rule, input)) {
		return undefined;
	}
	return `must be ${rule[1][2]}`;
}
