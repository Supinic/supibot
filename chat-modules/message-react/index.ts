import * as z from "zod";
import { SupiDate } from "supi-core";
import { defineChatModule } from "../../classes/chat-module.ts";

const DEFAULT_TIMEOUT = 2500;
const MAX_CAPTURE_RESPONSES = 10;

const applyRegexTemplate = (template: string, match: RegExpMatchArray): string => (
	template.replace(/\$(\$|[1-9]\d*)/g, (placeholder: string, group: string) => {
		if (group === "$") {
			return "$";
		}

		const index = Number(group);
		return (index < match.length) ? (match[index] ?? "") : placeholder;
	})
);

export default defineChatModule({
	name: "message-react",
	description: "According to arguments, reacts to a specific message(s) with a determined response.",
	platform: "all",
	scope: "channel",
	config: z.array(z.object({
		timeout: z.int().min(500).optional(),
		ignoreCase: z.boolean().optional(),
		response: z.string(),
		check: z.union([
			z.object({
				type: z.literal("string"),
				string: z.string()
			}),
			z.object({
				type: z.literal("includes"),
				mode: z.enum(["any", "all"]),
				values: z.array(z.string())
			}),
			z.object({
				type: z.literal("regex"),
				source: z.string(),
				capture: z.enum(["first", "all"]).optional()
			})
		])
	})),
	state: () => ({ timeout: [] as number[] }),
	handlers: {
		message (context, { config, state }) {
			const { channel, platform, user } = context;
			if (!user) {
				return;
			}
			else if (user.Name === platform.Self_Name) {
				return;
			}
			else if (channel.Mode === "Read") {
				return;
			}

			const now = SupiDate.now();
			const { message } = context;

			for (let i = 0; i < config.length; i++) {
				let passed: boolean;
				const item = config[i];
				const { ignoreCase = false, check, response, timeout = DEFAULT_TIMEOUT } = item;
				const checkMessage = (ignoreCase) ? message.toLowerCase() : message;

				const itemTimeout = state.timeout[i] ?? 0;
				if (now < itemTimeout) {
					continue;
				}

				let reply = response;
				if (check.type === "string") {
					const { string } = check;
					passed = (ignoreCase)
						? (checkMessage === string.toLowerCase())
						: (checkMessage === string);
				}
				else if (check.type === "includes") {
					const { mode, values } = check;
					if (mode === "any") {
						passed = values.some(i => (ignoreCase)
							? (checkMessage.includes(i.toLowerCase()))
							: (checkMessage.includes(i))
						);
					}
					else {
						passed = values.every(i => (ignoreCase)
							? (checkMessage.includes(i.toLowerCase()))
							: (checkMessage.includes(i))
						);
					}
				}
				else {
					const { source, capture } = check;
					const sourceRegex = core.Utils.parseRegExp(source);
					if (!sourceRegex) {
						continue;
					}

					let flags = sourceRegex.flags;
					if (ignoreCase && !sourceRegex.ignoreCase) {
						flags += "i";
					}
					if (capture === "all" && !sourceRegex.global) {
						flags += "g";
					}

					const regex = new RegExp(sourceRegex.source, flags);
					if (capture === "all") {
						const strings = new Set<string>();
						for (const match of message.matchAll(regex)) {
							const string = applyRegexTemplate(response, match);
							if (string) {
								strings.add(string);
							}
							if (strings.size >= MAX_CAPTURE_RESPONSES) {
								break;
							}
						}

						passed = (strings.size > 0);
						reply = [...strings].join(" ");
					}
					else if (capture === "first") {
						const match = regex.exec(message);
						if (!match) {
							continue;
						}

						reply = applyRegexTemplate(response, match);
						passed = (reply.length > 0);
					}
					else {
						passed = regex.test(message);
					}
				}

				if (passed) {
					void channel.send(reply);
					state.timeout[i] = now + timeout;
				}
			}
		}
	}
});
