import { test, expect } from "vitest";
import config from "@commitlint/config-conventional";

test("exports @commitlint/config-conventional", async () => {
	await expect(import("./index.js")).resolves.toHaveProperty("default", config);
});
