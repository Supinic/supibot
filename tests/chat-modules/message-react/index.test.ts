import assert from "node:assert/strict";
import { after, beforeEach, describe, it, mock } from "node:test";

import { Utils } from "supi-core";
import { createTestChannel, createTestPlatform, createTestUser } from "../../test-utils.ts";
import messageReactChatModule from "../../../chat-modules/message-react/index.ts";

type Overrides = {
	capture?: "first" | "all" | undefined;
	source?: string;
	response?: string;
	ignoreCase?: boolean;
};

describe("message-react", () => {
	const execute = messageReactChatModule.handlers?.message;
	assert.ok(execute, "Message react does not have a message handler");

	const platform = createTestPlatform({ selfName: "bot" });
	const channel = createTestChannel(1, platform);
	const user = createTestUser({ Name: "viewer", ID: 1, Twitch_ID: "viewer-id" });

	const core = {
		Utils: new Utils()
	} satisfies Pick<typeof globalThis.core, "Utils">;
	globalThis.core = core as typeof globalThis.core;

	const context = {
		user,
		platform,
		channel,
		event: "message" as const,
		data: { customRewardId: null }
	};

	const send = mock.method(channel, "send", () => Promise.resolve());
	beforeEach(() => send.mock.resetCalls());
	after(() => send.mock.restore());

	const getOptions = (overrides: Overrides = {}) => {
		const { capture, source, response, ignoreCase } = {
			capture: "all" as const,
			source: "/\\bS#(\\d+)\\b/",
			response: "https://example.com/$1",
			ignoreCase: true,
			...overrides
		};

		return {
			config: [{
				check: { type: "regex" as const, source, capture },
				response,
				ignoreCase
			}],
			state: { timeout: [] as number[] }
		};
	};

	const cases = [
		["single occurrence", "all", "S#123", ["https://example.com/123"]],
		["embedded occurrence", "all", "See S#123 please", ["https://example.com/123"]],
		["multiple occurrences", "all", "S#123 S#456", ["https://example.com/123 https://example.com/456"]],
		["duplicate occurrences", "all", "S#123 S#123", ["https://example.com/123"]],
		["case insensitivity", "all", "s#123", ["https://example.com/123"]],
		["first occurrence only", "first", "S#123 S#456", ["https://example.com/123"]],
		["static response", undefined, "S#123", ["https://example.com/$1"]],
		["no match", "all", "S#abc", []]
	] as const;

	describe("basic usage", () => {
		for (const [name, capture, message, expected] of cases) {
			it(name, async () => {
				const options = getOptions({ capture });
				await execute({ ...context, message }, options);

				assert.deepEqual(send.mock.calls.map(i => i.arguments[0]), expected);
			});
		}
	});

	it("substitutes multiple groups and preserves case", async () => {
		const options = getOptions({
			source: "/S#(\\d+):([a-z]+)/",
			response: "$2/$1"
		});

		await execute({ ...context, message: "S#123:AbCd" }, options);
		assert.deepEqual(send.mock.calls.map(i => i.arguments[0]), ["AbCd/123"]);
	});

	it("limits the number of unique responses", async () => {
		const options = getOptions();
		const ids = Array.from({ length: 15 }, (i, index) => index + 1);

		const message = ids.map(i => `S#${i}`).join(" ");
		await execute({ ...context, message }, options);

		assert.deepEqual(send.mock.calls.map(i => i.arguments[0]), [
			ids.slice(0, 10).map(i => `https://example.com/${i}`).join(" ")
		]);
	});

	it("respects the cooldown", async () => {
		const options = getOptions();
		await execute({ ...context, message: "S#123" }, options);
		await execute({ ...context, message: "S#456" }, options);
		assert.deepEqual(send.mock.calls.map(i => i.arguments[0]), ["https://example.com/123"]);
	});
});
