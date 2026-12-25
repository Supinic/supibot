import assert from "node:assert/strict";
import { it, describe, beforeEach, afterEach } from "node:test";

import { Command } from "../../../classes/command.ts";
import { createTestUser, createTestPlatform, TestWorld } from "../../test-utils.ts";
import cryptoCommandDefinition from "../../../commands/crypto/index.ts";

type GotOptions = { url: string, searchParams?: Record<string, string> };

describe("$crypto", () => {
	const world = new TestWorld();
	const cmd = new Command(cryptoCommandDefinition);
	const context = Command.createFakeContext(cmd, {
		platformSpecificData: null,
		user: createTestUser(),
		platform: createTestPlatform()
	});

	let coingeckoParams: Record<string, string> | undefined;
	const apiKey = process.env.API_CRYPTO_GECKO;

	beforeEach(() => {
		world.install();
		process.env.API_CRYPTO_GECKO = "test-key";
		coingeckoParams = undefined;

		// CoinGecko's simple/price answer, keyed by the coin id that was asked for
		const got = (instance: string) => async (options: GotOptions) => {
			if (instance === "GenericAPI") {
				coingeckoParams = options.searchParams;
				const id = options.searchParams?.ids ?? "";
				return { body: (id === "nano") ? { nano: { usd: 0.7, eur: 0.6 } } : {} };
			}

			return { url: "https://www.coindesk.com/price/xno" };
		};
		(globalThis.core as unknown as { Got: { get: typeof got } }).Got = { get: got };
	});

	afterEach(() => {
		world.reset();
		if (apiKey === undefined) {
			delete process.env.API_CRYPTO_GECKO;
		}
		else {
			process.env.API_CRYPTO_GECKO = apiKey;
		}
	});

	it("looks Nano up by its XNO ticker", async () => {
		const result = await cmd.execute(context, "xno");

		assert.strictEqual(coingeckoParams?.ids, "nano");
		assert.strictEqual(result.success, true);
		assert.match(String(result.reply), /^Current price of XNO: \$0\.7 €0\.6/);
	});
});
