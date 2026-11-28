import { SupiDate } from "supi-core";
import assert from "node:assert/strict";
import { it, describe, beforeEach, afterEach, after, mock } from "node:test";

import { Command } from "../../../classes/command.ts";
import * as commandUtils from "../../../utils/command-utils.ts";
import { permissions as userPermissions } from "../../../classes/user.ts";
import type { FishingData } from "../../../commands/fish/subcommands/fishing-utils.ts";
import { createTestUser, createTestPlatform, createTestChannel, TestWorld } from "../../test-utils.ts";

const HOUR = 36e5;
const NOW = 1_800_000_000_000;

describe("$fish", async () => {
	const world = new TestWorld();
	const rolls: number[] = [];
	let now = NOW;
	let fishData: FishingData | null = null;

	const randomMock = mock.module("../../../utils/command-utils.ts", {
		namedExports: {
			...commandUtils,
			randomInt: (min: number, max: number) => {
				const roll = rolls.shift() ?? max;
				assert.ok(roll >= min && roll <= max);
				return roll;
			}
		}
	});
	const fishCommandDefinition = (await import("../../../commands/fish/index.ts")).default;
	const { getInitialStats, addFish, addJunk } = await import("../../../commands/fish/subcommands/fishing-utils.ts");

	const cmd = new Command(fishCommandDefinition);
	const baseUser = createTestUser({ Name: "foobar", ID: 1234 });
	const basePlatform = createTestPlatform();
	const baseContext = Command.createFakeContext(cmd, {
		platformSpecificData: null,
		user: baseUser,
		platform: basePlatform
	});

	beforeEach((test) => {
		assert.ok("mock" in test);
		world.reset();
		world.install();
		fishData = null;
		now = NOW;
		rolls.length = 0;

		test.mock.method(SupiDate, "now", () => now);
		test.mock.method(baseUser, "getDataProperty", async (key: string) => {
			assert.strictEqual(key, "fishData");
			return structuredClone(fishData);
		});
		test.mock.method(baseUser, "setDataProperty", async (key: string, value: FishingData) => {
			assert.strictEqual(key, "fishData");
			fishData = structuredClone(value);
		});
		test.mock.method(baseContext, "getBestAvailableEmote", async (emotes: readonly string[], fallback: string) => fallback);
	});

	afterEach(() => { world.reset(); });
	after(() => {
		randomMock.restore();
	});

	describe("fish", () => {
		it("initializes data on the first attempt and enforces cooldown", async () => {
			const result1 = await cmd.execute(baseContext);
			assert.notStrictEqual(result1.success, false);
			assert.ok(fishData);
			assert.strictEqual(fishData.lifetime.attempts, 1);
			assert.strictEqual(fishData.catch.dryStreak, 1);
			assert.strictEqual(fishData.lifetime.dryStreak, 1);
			assert.strictEqual(fishData.catch.fish, 0);
			assert.ok(fishData.readyTimestamp > now);

			const previousData = structuredClone(fishData);
			const result2 = await cmd.execute(baseContext);
			assert.strictEqual(result2.success, false);
			assert.ok(fishData);
			assert.deepStrictEqual(fishData, previousData);
		});

		it("records a fish, resets dry streak and updates size records", async () => {
			const result1 = await cmd.execute(baseContext);
			assert.notStrictEqual(result1.success, false);
			assert.ok(fishData);

			now = fishData.readyTimestamp;
			rolls.push(1, 1, 42); // Catch, weighted fish, size

			const result2 = await cmd.execute(baseContext, "fish");
			assert.notStrictEqual(result2.success, false);
			assert.ok(fishData);

			const { catch: catchData, lifetime, readyTimestamp } = fishData;
			assert.strictEqual(catchData.types["🦂"], 1);
			assert.strictEqual(catchData.fish, 1);
			assert.strictEqual(lifetime.fish, 1);
			assert.strictEqual(lifetime.attempts, 2);
			assert.strictEqual(catchData.dryStreak, 0);
			assert.strictEqual(catchData.luckyStreak, 1);
			assert.strictEqual(lifetime.luckyStreak, 1);
			assert.strictEqual(lifetime.maxFishSize, 42);
			assert.strictEqual(lifetime.maxFishType, "🦂");
			assert.strictEqual(readyTimestamp, now + HOUR / 2);
		});

		it("records junk separately from fish", async () => {
			rolls.push(2, 30_000, 1, 1);

			const result = await cmd.execute(baseContext);
			assert.notStrictEqual(result.success, false);
			assert.ok(fishData);

			const { catch: catchData, lifetime } = fishData;
			assert.strictEqual(catchData.types["🥫"], 1);
			assert.strictEqual(catchData.junk, 1);
			assert.strictEqual(lifetime.junk, 1);
			assert.strictEqual(catchData.fish, 0);
			assert.strictEqual(lifetime.fish, 0);
		});

		describe("bait usage", () => {
			for (const bait of ["worm", "🪱"]) {
				it(`uses ${bait} as bait`, async () => {
					fishData = getInitialStats();
					fishData.coins = 10;

					const result = await cmd.execute(baseContext, bait);
					assert.notStrictEqual(result.success, false);
					assert.ok(fishData);

					assert.strictEqual(fishData.coins, 8);
					assert.strictEqual(fishData.lifetime.baitUsed, 1);
					assert.strictEqual(fishData.lifetime.attempts, 1);
				});
			}

			it("rejects unaffordable bait", async () => {
				const result = await cmd.execute(baseContext, "cricket");
				assert.strictEqual(result.success, false);
				assert.strictEqual(fishData, null);
			});
		});
	});

	describe("trap", () => {
		it("sets traps and prevents premature retrieval and regular fishing", async () => {
			const result1 = await cmd.execute(baseContext, "trap");
			assert.notStrictEqual(result1.success, false);
			assert.ok(fishData);
			assert.deepStrictEqual(fishData.trap, { active: true, start: now, end: now + HOUR, duration: HOUR });
			assert.strictEqual(fishData.lifetime.trap?.times, 0);

			const previousData = structuredClone(fishData);
			const result2 = await cmd.execute(baseContext, "trap");
			assert.strictEqual(result2.success, false);

			const result3 = await cmd.execute(baseContext, "trap", "reset");
			assert.strictEqual(result3.success, false);

			const result4 = await cmd.execute(baseContext);
			assert.strictEqual(result4.success, false);
			assert.ok(fishData);
			assert.deepStrictEqual(fishData, previousData);
		});

		it("retrieves a completed trap and records its catch", async () => {
			const result1 = await cmd.execute(baseContext, "trap");
			assert.notStrictEqual(result1.success, false);
			now += HOUR;

			rolls.push(75, 1, 1, 2, 1, 1); // efficiency, fish, weighted fish, junk, weighted junk

			const result2 = await cmd.execute(baseContext, "trap");
			assert.notStrictEqual(result2.success, false);
			assert.ok(fishData);

			const { catch: catchData, trap, lifetime } = fishData;
			assert.strictEqual(trap?.active, false);
			assert.deepStrictEqual(lifetime.trap, { times: 1, timeSpent: HOUR, bestFishCatch: 1, cancelled: 0 });
			assert.strictEqual(catchData.fish, 1);
			assert.strictEqual(catchData.junk, 1);
			assert.strictEqual(catchData.types["🦂"], 1);
			assert.strictEqual(catchData.types["🥫"], 1);
			assert.strictEqual(lifetime.fish, 1);
			assert.strictEqual(lifetime.junk, 1);
		});

		it("reset retrieves exactly once and sets up a new trap", async () => {
			const result1 = await cmd.execute(baseContext, "trap");
			assert.notStrictEqual(result1.success, false);

			now += HOUR;
			rolls.push(75, 1, 1);

			const result2 = await cmd.execute(baseContext, "trap", "reset");
			assert.notStrictEqual(result2.success, false);
			assert.ok(fishData);

			const { catch: catchData, trap, lifetime } = fishData;
			assert.deepStrictEqual(trap, { active: true, start: now, end: now + HOUR, duration: HOUR });
			assert.strictEqual(lifetime.trap?.times, 1);
			assert.strictEqual(lifetime.trap?.timeSpent, HOUR);
			assert.strictEqual(catchData.fish, 1);
			assert.strictEqual(lifetime.fish, 1);
		});

		it("reset sets a trap if none exists", async () => {
			const result = await cmd.execute(baseContext, "net", "reset");
			assert.notStrictEqual(result.success, false);
			assert.ok(fishData);
			assert.strictEqual(fishData.trap?.active, true);
			assert.strictEqual(fishData.lifetime.trap?.times, 0);
		});

		it("cancels a trap without awarding a catch, including legacy data", async () => {
			const result1 = await cmd.execute(baseContext, "trap");
			assert.notStrictEqual(result1.success, false);
			assert.ok(fishData);

			delete fishData.lifetime.trap;

			const result2 = await cmd.execute(baseContext, "trap", "cancel");
			assert.notStrictEqual(result2.success, false);
			const updatedData = await baseUser.getDataProperty("fishData");
			assert.ok(updatedData);

			const { catch: catchData, trap, lifetime } = updatedData;
			assert.strictEqual(trap?.active, false);
			assert.strictEqual(lifetime.trap?.cancelled, 1);
			assert.strictEqual(lifetime.trap?.times, 0);
			assert.strictEqual(catchData.fish, 0);
			assert.strictEqual(catchData.junk ?? 0, 0);

			const result3 = await cmd.execute(baseContext, "trap", "cancel");
			assert.strictEqual(result3.success, false);
		});
	});

	describe("sell", () => {
		beforeEach(() => {
			fishData = getInitialStats();
			fishData.catch.types = { "🐟": 3, "🐠": 1, "🥫": 2 };
			fishData.catch.fish = fishData.lifetime.fish = 4;
			fishData.catch.junk = fishData.lifetime.junk = 2;
		});

		it("sells one fish", async () => {
			const result = await cmd.execute(baseContext, "sell", "🐟");
			assert.notStrictEqual(result.success, false);
			assert.ok(fishData);

			const { catch: catchData, coins, lifetime } = fishData;
			assert.strictEqual(catchData.types["🐟"], 2);
			assert.strictEqual(catchData.fish, 3);
			assert.strictEqual(lifetime.fish, 4);
			assert.strictEqual(lifetime.sold, 1);
			assert.strictEqual(coins, 50);
			assert.strictEqual(lifetime.coins, 50);
		});

		it("caps the amount sold at the number owned", async () => {
			const result = await cmd.execute(baseContext, "sell", "🐟", "10");
			assert.notStrictEqual(result.success, false);
			assert.ok(fishData);

			const { catch: catchData, coins, lifetime } = fishData;
			assert.strictEqual(catchData.types["🐟"], 0);
			assert.strictEqual(catchData.fish, 1);
			assert.strictEqual(lifetime.sold, 3);
			assert.strictEqual(coins, 150);
		});

		it("sells duplicates while keeping one of each fish", async () => {
			const result = await cmd.execute(baseContext, "sell", "duplicate", "fish");
			assert.notStrictEqual(result.success, false);
			assert.ok(fishData);

			const { catch: catchData, coins, lifetime } = fishData;
			assert.strictEqual(catchData.types["🐟"], 1);
			assert.strictEqual(catchData.types["🐠"], 1);
			assert.strictEqual(catchData.fish, 2);
			assert.strictEqual(lifetime.sold, 2);
			assert.strictEqual(coins, 100);
		});

		it("sells all junk without affecting fish", async () => {
			const result = await cmd.execute(baseContext, "sell", "all", "junk");
			assert.notStrictEqual(result.success, false);
			assert.ok(fishData);

			const { catch: catchData, coins, lifetime } = fishData;
			assert.strictEqual(catchData.types["🥫"], 0);
			assert.strictEqual(catchData.junk, 0);
			assert.strictEqual(catchData.fish, 4);
			assert.strictEqual(lifetime.junk, 2);
			assert.strictEqual(lifetime.scrapped, 2);
			assert.strictEqual(coins, 16);
			assert.strictEqual(lifetime.coins, 16);
		});

		it("rejects invalid sales without changing data", async () => {
			assert.ok(fishData);
			const previous = structuredClone(fishData);
			const result1 = await cmd.execute(baseContext, "sell", "🐟", "0");
			assert.strictEqual(result1.success, false);

			const result2 = await cmd.execute(baseContext, "sell", "🐟", "1.5");
			assert.strictEqual(result2.success, false);

			const result3 = await cmd.execute(baseContext, "sell", "all");
			assert.strictEqual(result3.success, false);

			const result4 = await cmd.execute(baseContext, "sell", "invalid");
			assert.strictEqual(result4.success, false);
			assert.ok(fishData);
			assert.deepStrictEqual(fishData, previous);
		});
	});

	describe("show", () => {
		it("does not initialize data for a new user", async () => {
			const result = await cmd.execute(baseContext, "show");
			assert.notStrictEqual(result.success, false);
			assert.strictEqual(fishData, null);
		});

		it("shows fish and junk collections without modifying them", async () => {
			fishData = getInitialStats();
			fishData.lifetime.attempts = 2;
			addFish(fishData, "🐟");
			addJunk(fishData, "🥫");

			const previous = structuredClone(fishData);
			const result1 = await cmd.execute(baseContext, "show");
			assert.ok(result1.reply?.includes("🐟"));

			const result2 = await cmd.execute(baseContext, "collection", "junk");
			assert.ok(result2.reply?.includes("🥫"));
			assert.ok(fishData);
			assert.deepStrictEqual(fishData, previous);
		});
	});

	describe("config", () => {
		it("rejects configuration in private messages", async () => {
			const result = await cmd.execute(baseContext, "config", "whisper", "on");
			assert.strictEqual(result.success, false);
		});

		it("updates the channel's whisper configuration", async (test) => {
			const channel = createTestChannel(1, basePlatform);
			const context = Command.createFakeContext(cmd, {
				platformSpecificData: null,
				user: baseUser,
				platform: basePlatform,
				channel
			});

			let fishConfig: { whisperOnFailure?: boolean } = {};
			test.mock.method(context, "getUserPermissions", async () => ({ flag: userPermissions.channelOwner }));
			test.mock.method(channel, "getDataProperty", async () => structuredClone(fishConfig));
			test.mock.method(channel, "setDataProperty", async (_key: string, value: typeof fishConfig) => {
				fishConfig = structuredClone(value);
			});

			const result1 = await cmd.execute(context, "config", "whisper", "on");
			assert.notStrictEqual(result1.success, false);
			assert.strictEqual(fishConfig.whisperOnFailure, true);

			const result2 = await cmd.execute(context, "config", "whisper", "off");
			assert.notStrictEqual(result2.success, false);
			assert.strictEqual(fishConfig.whisperOnFailure, false);
		});
	});
});
