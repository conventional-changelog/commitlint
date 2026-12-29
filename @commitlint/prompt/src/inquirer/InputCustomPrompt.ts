import {
	AbortPromptError,
	createPrompt,
	ExitPromptError,
	isEnterKey,
	isTabKey,
	makeTheme,
	useEffect,
	useKeypress,
	usePrefix,
	useRef,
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
	tabCompletionDelimiters?: string[];
	maxLength(answers?: Result): number;
	forceLeadingBlankFn(input: string): string;
	validate?(input: string, answers?: Result): boolean | string | Promise<boolean | string>;
	filter?(input: string, answers?: Result): string;
	transformer?(value: string, answers?: Result, options?: Record<string, unknown>): string;
}

export function buildDelimiterPattern(delimiters: string[], flags = ""): RegExp {
	const patterns = delimiters.map((delimiter) =>
		delimiter === "," ? ", ?" : delimiter.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
	);
	return new RegExp(patterns.join("|"), flags);
}

interface InternalInputCustomConfig extends InputCustomConfig {
	onClose?: () => void;
}

const rawPrompt = createPrompt<string, InternalInputCustomConfig>((config, done) => {
	if (!config.maxLength) {
		throw new Error("You must provide a `maxLength` parameter");
	}

	const theme = makeTheme({}, undefined);
	const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
	const statusRef = useRef<"idle" | "loading" | "done">("idle");
	statusRef.current = status;
	const [value, setValue] = useState("");
	const [errorMsg, setError] = useState<string | undefined>(undefined);
	const prefix = usePrefix({ status, theme });

	// On non-TTY (piped) EOF, @inquirer/core clears effects without rejecting.
	// Abort if readline closes while idle so callers receive ExitPromptError.
	useEffect((rl) => {
		if (!config.onClose) {
			return;
		}
		const onClose = () => {
			if (statusRef.current === "idle") {
				config.onClose?.();
			}
		};
		rl.on("close", onClose);
		return () => {
			rl.removeListener("close", onClose);
		};
	}, []);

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
				const fullMatch = tabCompletion.find((item) => item.startsWith(line) && item !== line);
				if (fullMatch) {
					line = fullMatch;
				} else if (!tabCompletion.includes(line) && config.tabCompletionDelimiters?.length) {
					const pattern = buildDelimiterPattern(config.tabCompletionDelimiters, "g");
					let lastEnd = 0;
					for (const match of line.matchAll(pattern)) {
						lastEnd = (match.index ?? 0) + match[0].length;
					}
					if (lastEnd > 0) {
						const prefix = line.slice(0, lastEnd);
						const segment = line.slice(lastEnd);
						if (segment.length > 0) {
							const segmentMatch = tabCompletion.find(
								(item) => item.startsWith(segment) && item !== segment,
							);
							if (segmentMatch) {
								line = prefix + segmentMatch;
							}
						}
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

const InputCustomPrompt = async (
	config: InputCustomConfig,
	context?: {
		input?: NodeJS.ReadableStream;
		output?: NodeJS.WritableStream;
		signal?: AbortSignal;
		clearPromptOnDone?: boolean;
	},
): Promise<string> => {
	const controller = new AbortController();
	const signal = context?.signal
		? AbortSignal.any([context.signal, controller.signal])
		: controller.signal;
	try {
		return await rawPrompt(
			{ ...config, onClose: () => controller.abort() },
			{ ...context, signal },
		);
	} catch (err) {
		if (err instanceof AbortPromptError && !context?.signal?.aborted) {
			throw new ExitPromptError("User force closed the prompt with EOF");
		}
		throw err;
	}
};

export default InputCustomPrompt;
