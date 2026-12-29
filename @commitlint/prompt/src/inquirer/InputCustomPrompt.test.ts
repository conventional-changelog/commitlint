import { ExitPromptError } from "@inquirer/core";
import { render } from "@inquirer/testing";
import { expect, test } from "vitest";

import InputCustomPrompt, { type InputCustomConfig } from "./InputCustomPrompt.js";

const baseConfig: InputCustomConfig = {
	name: "type",
	message: "type:",
	maxLength: () => 20,
	forceLeadingBlankFn: (value) => value,
};

test("keeps guidance text visible after submitting an answer", async () => {
	const { answer, events, getScreen } = await render(InputCustomPrompt as any, {
		...baseConfig,
		log: () => "Please enter a type:\n",
	});

	expect(getScreen()).toContain("Please enter a type:");

	events.type("feat");
	events.keypress("enter");

	expect(await answer).toBe("feat");
	expect(getScreen()).toContain("Please enter a type:");
	expect(getScreen()).toContain("feat");
});

test("clears validation error on tab completion and accepts completed value", async () => {
	const { answer, events, getScreen, nextRender } = await render(InputCustomPrompt as any, {
		...baseConfig,
		tabCompletion: [{ value: "feat" }, { value: "fix" }],
		validate: (value: string) =>
			value === "feat" || value === "fix" ? true : "type must be one of feat, fix.",
	});

	events.type("fi");
	events.keypress("enter");
	await nextRender();

	expect(getScreen()).toContain("type must be one of feat, fix.");

	events.keypress("tab");
	expect(getScreen()).toContain("fix");
	expect(getScreen()).not.toContain("type must be one of feat, fix.");

	events.keypress("enter");
	expect(await answer).toBe("fix");
	expect(getScreen()).not.toContain("type must be one of feat, fix.");
});

test("updates remaining character counter while typing", async () => {
	const { answer, events, getScreen } = await render(InputCustomPrompt as any, {
		...baseConfig,
		maxLength: () => 10,
	});

	expect(getScreen()).toContain("10 characters left");

	events.type("hello");
	expect(getScreen()).toContain("5 characters left");

	events.keypress("enter");
	expect(await answer).toBe("hello");
});

test("applies forceLeadingBlankFn on submit", async () => {
	const { answer, events } = await render(InputCustomPrompt as any, {
		...baseConfig,
		name: "body",
		message: "body:",
		forceLeadingBlankFn: (value: string) => `\n${value}`,
	});

	events.type("details");
	events.keypress("enter");

	expect(await answer).toBe("\ndetails");
});

test("rejects with ExitPromptError when non-TTY input closes while idle", async () => {
	const { answer, input } = await render(InputCustomPrompt as any, baseConfig);

	input.end();

	await expect(answer).rejects.toThrow(ExitPromptError);
});

test.each([
	["cli,pr", "cli,prompt"],
	["cli, pr", "cli, prompt"],
	["cli/pr", "cli/prompt"],
	["cli\\pr", "cli\\prompt"],
	["cli,prompt,co", "cli,prompt,core"],
])("tab completes the last scope segment for %j -> %j", async (typed, expected) => {
	const { answer, events, getScreen } = await render(InputCustomPrompt as any, {
		...baseConfig,
		name: "scope",
		message: "scope:",
		tabCompletion: [{ value: "cli" }, { value: "core" }, { value: "prompt" }],
		tabCompletionDelimiters: ["/", "\\", ","],
	});

	events.type(typed);
	events.keypress("tab");

	expect(getScreen()).toContain(expected);

	events.keypress("enter");
	expect(await answer).toBe(expected);
});

test("tab completes second scope segment and clears previous error", async () => {
	const { answer, events, getScreen, nextRender } = await render(InputCustomPrompt as any, {
		...baseConfig,
		name: "scope",
		message: "scope:",
		tabCompletion: [{ value: "cli" }, { value: "prompt" }],
		tabCompletionDelimiters: ["/", "\\", ","],
		validate: (value: string) =>
			value === "cli,prompt" ? true : "scope must be one of cli, prompt.",
	});

	events.type("cli,pr");
	events.keypress("enter");
	await nextRender();

	expect(getScreen()).toContain("scope must be one of cli, prompt.");

	events.keypress("tab");
	expect(getScreen()).toContain("cli,prompt");
	expect(getScreen()).not.toContain("scope must be one of cli, prompt.");

	events.keypress("enter");
	expect(await answer).toBe("cli,prompt");
});

test("tab completes a scope that contains a delimiter before splitting", async () => {
	const { answer, events, getScreen } = await render(InputCustomPrompt as any, {
		...baseConfig,
		name: "scope",
		message: "scope:",
		tabCompletion: [{ value: "ui/button" }, { value: "badge" }],
		tabCompletionDelimiters: ["/", "\\", ","],
	});

	events.type("ui/b");
	events.keypress("tab");

	expect(getScreen()).toContain("ui/button");

	events.keypress("enter");
	expect(await answer).toBe("ui/button");
});

test("tab advances an exact match that is a prefix of another option", async () => {
	const { answer, events, getScreen } = await render(InputCustomPrompt as any, {
		...baseConfig,
		name: "scope",
		message: "scope:",
		tabCompletion: [{ value: "core" }, { value: "core-utils" }],
		tabCompletionDelimiters: ["/", "\\", ","],
	});

	events.type("core");
	events.keypress("tab");

	expect(getScreen()).toContain("core-utils");

	events.keypress("enter");
	expect(await answer).toBe("core-utils");
});

test("tab keeps an exact scope containing a delimiter instead of completing its last segment", async () => {
	const { answer, events, getScreen } = await render(InputCustomPrompt as any, {
		...baseConfig,
		name: "scope",
		message: "scope:",
		tabCompletion: [{ value: "ui/button" }, { value: "button-utils" }],
		tabCompletionDelimiters: ["/", "\\", ","],
	});

	events.type("ui/button");
	events.keypress("tab");

	expect(getScreen()).toContain("ui/button");
	expect(getScreen()).not.toContain("ui/button-utils");

	events.keypress("enter");
	expect(await answer).toBe("ui/button");
});
