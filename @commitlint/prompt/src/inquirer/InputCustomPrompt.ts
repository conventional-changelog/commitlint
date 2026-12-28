import {
	createPrompt,
	isEnterKey,
	isTabKey,
	makeTheme,
	useKeypress,
	usePrefix,
	useState,
} from "@inquirer/core";
import pc from "picocolors";

import type { Result, ResultPart } from "../library/types.js";

export interface InputCustomCompletionOption {
	value: string;
	description?: string;
}

export interface InputCustomConfig {
	name: ResultPart;
	message: string;
	answers?: Result;
	log?(answers?: Result): string;
	tabCompletion?: InputCustomCompletionOption[];
	maxLength(answers?: Result): number;
	forceLeadingBlankFn(input: string): string;
	validate?(input: string, answers?: Result): boolean | string | Promise<boolean | string>;
	filter?(input: string, answers?: Result): string;
	transformer?(value: string, answers?: Result, options?: Record<string, unknown>): string;
}

const InputCustomPrompt: (config: InputCustomConfig) => Promise<string> = createPrompt<
	string,
	InputCustomConfig
>((config, done) => {
	if (!config.maxLength) {
		throw new Error("You must provide a `maxLength` parameter");
	}

	const theme = makeTheme({}, undefined);
	const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
	const [value, setValue] = useState("");
	const [errorMsg, setError] = useState<string | undefined>(undefined);
	const prefix = usePrefix({ status, theme });

	const tabCompletion = (config.tabCompletion || [])
		.map((item) => item.value)
		.sort((a, b) => a.localeCompare(b));

	const measureInput = (input: string): number => {
		if (config.filter) {
			return config.filter(input, config.answers).length;
		}
		return input.length;
	};

	useKeypress(async (key, rl) => {
		if (status !== "idle") {
			return;
		}

		if (isEnterKey(key)) {
			setStatus("loading");
			const isValid = config.validate ? await config.validate(value, config.answers) : true;
			if (isValid === true) {
				// Add or remove leading blank if rule is active.
				const answer = config.forceLeadingBlankFn(value);
				setError(undefined);
				setValue(answer);
				setStatus("done");
				done(answer);
			} else {
				rl.write(value);
				setError(typeof isValid === "string" ? isValid : "Invalid input");
				setStatus("idle");
			}
		} else if (isTabKey(key) && tabCompletion.length > 0) {
			let line = value.trim();
			if (line.length > 0) {
				for (const item of tabCompletion) {
					if (item.startsWith(line) && item !== line) {
						line = item;
						break;
					}
				}
			}
			rl.clearLine(0);
			rl.write(line);
			setValue(line);
			setError(undefined);
		} else {
			setValue(rl.line);
			setError(undefined);
		}
	});

	const answered = status === "done";
	const header = config.log ? config.log(config.answers) : "";

	let promptLine = `${prefix} ${theme.style.message(config.message, status)}`;
	if (answered) {
		promptLine += ` ${pc.cyan(value)}`;
	} else if (config.transformer) {
		promptLine += ` ${config.transformer(value, config.answers, {})}`;
	} else {
		promptLine += ` ${value}`;
	}

	let bottomContent = "";
	if (errorMsg && !answered) {
		bottomContent = pc.red(">> ") + errorMsg;
	} else if (!answered) {
		const maxLength = config.maxLength(config.answers);
		if (maxLength < Infinity) {
			const lengthRemaining = maxLength - measureInput(value);
			const color = lengthRemaining <= 5 ? pc.red : lengthRemaining <= 10 ? pc.yellow : pc.gray;
			bottomContent = color(`${lengthRemaining} characters left`);
		}
	}

	return [`${header}${promptLine}`, bottomContent];
});

export default InputCustomPrompt;
