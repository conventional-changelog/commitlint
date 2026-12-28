import { test, expect } from "vitest";
import { RuleConfigSeverity } from "@commitlint/types";

import getForcedCaseFn, { getCaseError } from "./get-forced-case-fn.js";
import type { RuleEntry } from "./types.js";

test("should not apply", () => {
	let rule = getForcedCaseFn(["subject-case", [RuleConfigSeverity.Disabled]]);
	expect(rule("test")).toBe("test");
	expect(rule("test-foo")).toBe("test-foo");
	expect(rule("testFoo")).toBe("testFoo");
	expect(rule("TEST_FOO")).toBe("TEST_FOO");

	rule = getForcedCaseFn();
	expect(rule("test")).toBe("test");
	expect(rule("test-foo")).toBe("test-foo");
	expect(rule("testFoo")).toBe("testFoo");
	expect(rule("TEST_FOO")).toBe("TEST_FOO");

	rule = getForcedCaseFn(["subject-case", [RuleConfigSeverity.Warning, "never"]]);
	expect(rule("test")).toBe("test");
	expect(rule("test-foo")).toBe("test-foo");
	expect(rule("testFoo")).toBe("testFoo");
	expect(rule("TEST_FOO")).toBe("TEST_FOO");

	rule = getForcedCaseFn([
		"subject-case",
		[RuleConfigSeverity.Warning, "always", ["camel-case", "lowercase"]],
	]);
	expect(rule("test")).toBe("test");
	expect(rule("test-foo")).toBe("test-foo");
	expect(rule("testFoo")).toBe("testFoo");
	expect(rule("TEST_FOO")).toBe("TEST_FOO");
});

test("should throw error on invalid casing", () => {
	let rule = getForcedCaseFn(["subject-case", [RuleConfigSeverity.Warning, "always"]]);
	expect(() => rule("test")).toThrow('Unknown target case "undefined"');

	rule = getForcedCaseFn(["subject-case", [RuleConfigSeverity.Warning, "always", "foo"]]);
	expect(() => rule("test")).toThrow('Unknown target case "foo"');
});

const subjectCase = (value: unknown): RuleEntry => [
	"subject-case",
	[RuleConfigSeverity.Warning, "always", value],
];

test.each([
	["upper-case", "TEST_FOOBAR-BAZ BAZ"],
	["uppercase", "TEST_FOOBAR-BAZ BAZ"],
	["sentence-case", "TEST_FOOBar-baz baz"],
	["sentencecase", "TEST_FOOBar-baz baz"],
	["lower-case", "test_foobar-baz baz"],
	["lowercase", "test_foobar-baz baz"],
	["lowerCase", "test_foobar-baz baz"],
])("should convert text to %s", (value, expected) => {
	const rule = subjectCase(value);
	expect(getForcedCaseFn(rule)("TEST_FOOBar-baz baz")).toBe(expected);
	expect(getCaseError(rule, expected)).toBeUndefined();
});

test.each(["camel-case", "kebab-case", "snake-case", "pascal-case", "start-case"])(
	"should report text that can't be converted to %s safely",
	(value) => {
		const rule = subjectCase(value);
		expect(getForcedCaseFn(rule)("TEST_FOOBar-baz baz")).toBe("TEST_FOOBar-baz baz");
		expect(getCaseError(rule, "TEST_FOOBar-baz baz")).toBe(`must be ${value}`);
	},
);

test("should only convert text outside quotes", () => {
	expect(getForcedCaseFn(subjectCase("lower-case"))("Don't Update `ESLint` Or 'Vite'")).toBe(
		"don't update `ESLint` or 'Vite'",
	);
	expect(getForcedCaseFn(subjectCase("upper-case"))('add "ESLint" config')).toBe(
		'ADD "ESLint" CONFIG',
	);
	expect(getForcedCaseFn(subjectCase("sentence-case"))("add `eslint` config")).toBe(
		"Add `eslint` config",
	);
});

test("should not report text when the rule is not a single enforced case", () => {
	expect(getCaseError(undefined, "Foo")).toBeUndefined();
	expect(getCaseError(["subject-case", [RuleConfigSeverity.Disabled]], "Foo")).toBeUndefined();
	expect(getCaseError(subjectCase(["camel-case", "lowercase"]), "Foo Bar")).toBeUndefined();
	expect(
		getCaseError(["subject-case", [RuleConfigSeverity.Error, "never", "sentence-case"]], "Foo"),
	).toBeUndefined();
});
