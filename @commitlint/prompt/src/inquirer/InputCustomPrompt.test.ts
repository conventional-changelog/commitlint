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
