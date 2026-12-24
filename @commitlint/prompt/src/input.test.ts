/// <reference path="./inquirer/inquirer.d.ts" />

import { expect, test, vi } from "vitest";
// @ts-expect-error -- no typings
import config from "@commitlint/config-angular";
import load from "@commitlint/load";
import pc from "picocolors";
import { Answers, DistinctQuestion, InputCustomOptions, PromptModule } from "inquirer";

import { input } from "./input.js";

const testConfig = {
	parserPreset: config.parserPreset,
	rules: {
		...config.rules,
	},
};

vi.mock("@commitlint/load", () => ({
	default: vi.fn(() => testConfig),
}));

test("should work with all fields filled", async () => {
	const prompt = stub({
		"input-custom": {
			type: "fix",
			scope: "test",
			subject: "subject",
			body: "body",
			footer: "footer",
		},
	});
	const message = await input(prompt);
	expect(message).toEqual("fix(test): subject\n" + "\nbody\n" + "\nfooter");
});

test("should not add leading blank line to body and footer if rules are disabled", async () => {
	testConfig.rules["body-leading-blank"] = ["1", "never"];
	testConfig.rules["footer-leading-blank"] = ["1", "never"];
	const prompt = stub({
		"input-custom": {
			type: "fix",
			scope: "test",
			subject: "subject",
			body: "body",
			footer: "footer",
		},
	});
	const message = await input(prompt);
	expect(message).toEqual("fix(test): subject\n" + "body\n" + "footer");
	// reset config mock
	testConfig.rules["body-leading-blank"] = config.rules["body-leading-blank"];
	testConfig.rules["footer-leading-blank"] = config.rules["footer-leading-blank"];
});

test("should work without scope", async () => {
	const prompt = stub({
		"input-custom": {
			type: "fix",
			scope: "",
			subject: "subject",
			body: "body",
			footer: "footer",
		},
	});
	const message = await input(prompt);
	expect(message).toEqual("fix: subject\n" + "\nbody\n" + "\nfooter");
});

test("should apply the case enforced by case rules to the answers", async () => {
	const prompt = stub({
		"input-custom": {
			type: "fix",
			scope: "TEST",
			subject: "subject",
			body: "body",
			footer: "footer",
		},
	});
	const message = await input(prompt);
	expect(message).toEqual("fix(test): subject\n" + "\nbody\n" + "\nfooter");
});

test("should apply the enforced case before checking the type enum", async () => {
	const prompt = stub({
		"input-custom": {
			type: "FIX",
			scope: "test",
			subject: "subject",
			body: "body",
			footer: "footer",
		},
	});
	const message = await input(prompt);
	expect(message).toEqual("fix(test): subject\n" + "\nbody\n" + "\nfooter");
});

// https://github.com/conventional-changelog/commitlint/issues/3570
test("should store the subject in the enforced case", async () => {
	const message = await inputWithRule("subject-case", "lower-case", { subject: "HELLO WORLD" });
	expect(message).toEqual("fix: hello world");
});

test.each([
	["kebab-case", "my-pkg/sub-pkg"],
	["kebab-case", "core,ui-kit"],
])("should keep a scope that %s accepts: %s", async (scopeCase, scope) => {
	const message = await inputWithRule("scope-case", scopeCase, { scope });
	expect(message).toEqual(`fix(${scope}): subject`);
});

test.each([
	["lower-case", "#123 Fix Login"],
	["lower-case", "update `ESLint` config"],
	["kebab-case", "#123"],
])("should keep a subject that %s accepts: %s", async (subjectCase, subject) => {
	const message = await inputWithRule("subject-case", subjectCase, { subject });
	expect(message).toEqual(`fix: ${subject}`);
});

test("should keep quoted names when converting the subject", async () => {
	const message = await inputWithRule("subject-case", "lower-case", {
		subject: "Update `ESLint` config",
	});
	expect(message).toEqual("fix: update `ESLint` config");
});

test.each([
	["subject-case", "kebab-case", { subject: "add #123 fix" }],
	["subject-case", "start-case", { subject: "Add Module 1.0.0" }],
	["scope-case", "camel-case", { scope: "my-pkg" }],
])("should reject instead of rewriting when %s is %s", async (rule, value, answers) => {
	const spy = vi.spyOn(console, "error").mockImplementation(() => {});
	expect(await inputWithRule(rule, value, answers)).toEqual("");
	expect(spy).toHaveBeenLastCalledWith(
		new Error(`⚠ ${pc.bold(rule.split("-")[0])} must be ${value}.`),
	);
	spy.mockRestore();
});

test("should not change the body", async () => {
	const body = "See https://example.com/README and `ESLint`";
	const message = await inputWithRule("body-case", "lower-case", { body });
	expect(message).toEqual(`fix: subject\n\n${body}`);
});

test("should fail without type", async () => {
	const spy = vi.spyOn(console, "error");
	const prompt = stub({
		"input-custom": {
			type: "",
			scope: "",
			subject: "",
			body: "",
			footer: "",
		},
	});
	const message = await input(prompt);
	expect(message).toEqual("");
	expect(console.error).toHaveBeenCalledTimes(1);
	expect(console.error).toHaveBeenLastCalledWith(
		new Error(`⚠ ${pc.bold("type")} may not be empty.`),
	);
	spy.mockRestore();
});

test("should pass the config file and cwd on to load", async () => {
	const prompt = stub({
		"input-custom": {
			type: "fix",
			scope: "test",
			subject: "subject",
			body: "body",
			footer: "footer",
		},
	});
	const options = { cwd: "/some/project", file: "config/commitlint.config.js" };
	await input(prompt, options);
	expect(load).toHaveBeenLastCalledWith({}, options);
});

async function inputWithRule(rule: string, value: string, answers: Record<string, string>) {
	const original = testConfig.rules[rule];
	testConfig.rules[rule] = [2, "always", value];
	try {
		const defaults = { type: "fix", scope: "", subject: "subject", body: "", footer: "" };
		return await input(stub({ "input-custom": { ...defaults, ...answers } }));
	} finally {
		testConfig.rules[rule] = original;
	}
}

function stub(config: Record<string, Record<string, unknown>>): PromptModule {
	const prompt = async (questions: DistinctQuestion | DistinctQuestion[]): Promise<any> => {
		const result: Answers = {};
		const resolvedConfig = Array.isArray(questions) ? questions : [questions];
		for (const promptConfig of resolvedConfig) {
			const configType = promptConfig.type || "input";
			const questions = config[configType];
			if (!questions) {
				throw new Error(`Unexpected config type: ${configType}`);
			}
			let answer = questions[promptConfig.name!];
			if (answer == null) {
				throw new Error(`Unexpected config name: ${promptConfig.name}`);
			}
			// inquirer runs `filter` on the raw input before `validate`
			const filter = promptConfig.filter;
			if (filter) {
				answer = await filter(answer, result);
			}
			const validate = promptConfig.validate;
			if (validate) {
				const validationResult = await validate(answer, result);
				if (validationResult !== true) {
					throw new Error(validationResult || undefined);
				}
			}
			const forceLeadingBlankFn = (promptConfig as InputCustomOptions).forceLeadingBlankFn;
			if (forceLeadingBlankFn) {
				answer = forceLeadingBlankFn(answer as string);
			}
			result[promptConfig.name!] = answer;
		}
		return result;
	};
	prompt.registerPrompt = () => {
		return prompt;
	};
	prompt.restoreDefaultPrompts = () => true;
	prompt.prompts = {};
	return prompt as any as PromptModule;
}
