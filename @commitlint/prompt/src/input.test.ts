import { expect, test, vi } from "vitest";
import { ExitPromptError } from "@inquirer/core";
// @ts-expect-error -- no typings
import config from "@commitlint/config-angular";
import load from "@commitlint/load";
import pc from "picocolors";

import type { InputCustomConfig } from "./inquirer/InputCustomPrompt.js";
import { input, type PromptRunner } from "./input.js";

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
		type: "fix",
		scope: "test",
		subject: "subject",
		body: "body",
		footer: "footer",
	});
	const message = await input({}, prompt);
	expect(message).toEqual("fix(test): subject\n" + "\nbody\n" + "\nfooter");
});

test("should not add leading blank line to body and footer if rules are disabled", async () => {
	testConfig.rules["body-leading-blank"] = ["1", "never"];
	testConfig.rules["footer-leading-blank"] = ["1", "never"];
	const prompt = stub({
		type: "fix",
		scope: "test",
		subject: "subject",
		body: "body",
		footer: "footer",
	});
	const message = await input({}, prompt);
	expect(message).toEqual("fix(test): subject\n" + "body\n" + "footer");
	// reset config mock
	testConfig.rules["body-leading-blank"] = config.rules["body-leading-blank"];
	testConfig.rules["footer-leading-blank"] = config.rules["footer-leading-blank"];
});

test("should work without scope", async () => {
	const prompt = stub({
		type: "fix",
		scope: "",
		subject: "subject",
		body: "body",
		footer: "footer",
	});
	const message = await input({}, prompt);
	expect(message).toEqual("fix: subject\n" + "\nbody\n" + "\nfooter");
});

test("should fail without type", async () => {
	const spy = vi.spyOn(console, "error");
	const prompt = stub({
		type: "",
		scope: "",
		subject: "",
		body: "",
		footer: "",
	});
	const message = await input({}, prompt);
	expect(message).toEqual("");
	expect(console.error).toHaveBeenCalledTimes(1);
	expect(console.error).toHaveBeenLastCalledWith(
		new Error(`⚠ ${pc.bold("type")} may not be empty.`),
	);
	spy.mockRestore();
});

test("should pass the config file and cwd on to load", async () => {
	const prompt = stub({
		type: "fix",
		scope: "test",
		subject: "subject",
		body: "body",
		footer: "footer",
	});
	const options = { cwd: "/some/project", file: "config/commitlint.config.js" };
	await input(options, prompt);
	expect(load).toHaveBeenLastCalledWith({}, options);
});

test("should rethrow ExitPromptError when cancelled", async () => {
	const prompt: PromptRunner = async () => {
		throw new ExitPromptError("User force closed the prompt");
	};
	await expect(input({}, prompt)).rejects.toThrow(ExitPromptError);
});

test.each(["cli,prompt", "cli, prompt", "cli/prompt", "cli\\prompt"])(
	"should allow multiple scopes %j when scope-enum is configured",
	async (scope) => {
		testConfig.rules["scope-enum"] = [2, "always", ["cli", "core", "prompt"]];
		try {
			const prompt = stub({
				type: "fix",
				scope,
				subject: "subject",
				body: "body",
				footer: "footer",
			});
			const message = await input({}, prompt);
			expect(message).toEqual(`fix(${scope}): subject\n\nbody\n\nfooter`);
		} finally {
			delete testConfig.rules["scope-enum"];
		}
	},
);

test.each(["cli,invalid", "cli,"])(
	"should reject invalid multiple scope %j when scope-enum is configured",
	async (scope) => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		testConfig.rules["scope-enum"] = [2, "always", ["cli", "core", "prompt"]];
		try {
			const prompt = stub({
				type: "fix",
				scope,
				subject: "subject",
				body: "body",
				footer: "footer",
			});
			const message = await input({}, prompt);
			expect(message).toEqual("");
			expect(spy).toHaveBeenCalledTimes(1);
			expect(spy).toHaveBeenLastCalledWith(
				new Error(`⚠ ${pc.bold("scope")} must be one of cli, core, prompt.`),
			);
		} finally {
			delete testConfig.rules["scope-enum"];
			spy.mockRestore();
		}
	},
);

test("should still reject multiple values for type", async () => {
	const spy = vi.spyOn(console, "error").mockImplementation(() => {});
	try {
		const prompt = stub({
			type: "feat,fix",
			scope: "cli",
			subject: "subject",
			body: "body",
			footer: "footer",
		});
		const message = await input({}, prompt);
		expect(message).toEqual("");
		expect(spy).toHaveBeenCalledTimes(1);
	} finally {
		spy.mockRestore();
	}
});

test("should respect scope-delimiter-style when validating multiple scopes", async () => {
	const spy = vi.spyOn(console, "error").mockImplementation(() => {});
	testConfig.rules["scope-enum"] = [2, "always", ["cli", "core", "prompt"]];
	testConfig.rules["scope-delimiter-style"] = [2, "always", [","]];
	try {
		const rejected = await input(
			{},
			stub({
				type: "fix",
				scope: "cli/prompt",
				subject: "subject",
				body: "body",
				footer: "footer",
			}),
		);
		expect(rejected).toEqual("");
		expect(spy).toHaveBeenCalledTimes(1);

		const accepted = await input(
			{},
			stub({
				type: "fix",
				scope: "cli,prompt",
				subject: "subject",
				body: "body",
				footer: "footer",
			}),
		);
		expect(accepted).toEqual("fix(cli,prompt): subject\n\nbody\n\nfooter");
	} finally {
		delete testConfig.rules["scope-enum"];
		delete testConfig.rules["scope-delimiter-style"];
		spy.mockRestore();
	}
});

test("should apply scope-case to each scope segment without changing delimiters", async () => {
	const previousScopeCase = testConfig.rules["scope-case"];
	testConfig.rules["scope-case"] = [2, "always", "kebab-case"];
	let transformed = "";
	try {
		await input({}, async (promptConfig: InputCustomConfig) => {
			if (promptConfig.name === "scope" && promptConfig.transformer) {
				transformed = promptConfig.transformer("a,core", promptConfig.answers, {});
				return "a,core";
			}
			return promptConfig.forceLeadingBlankFn(promptConfig.name === "type" ? "fix" : "text");
		});
		expect(transformed).toBe("a,core");
	} finally {
		if (previousScopeCase === undefined) {
			delete testConfig.rules["scope-case"];
		} else {
			testConfig.rules["scope-case"] = previousScopeCase;
		}
	}
});

function stub(answers: Record<string, string>): PromptRunner {
	return async (promptConfig: InputCustomConfig): Promise<string> => {
		const answer = answers[promptConfig.name];
		if (answer == null) {
			throw new Error(`Unexpected config name: ${promptConfig.name}`);
		}
		if (promptConfig.validate) {
			const validationResult = await promptConfig.validate(answer, promptConfig.answers);
			if (validationResult !== true) {
				throw new Error(validationResult || undefined);
			}
		}
		return promptConfig.forceLeadingBlankFn(answer);
	};
}
