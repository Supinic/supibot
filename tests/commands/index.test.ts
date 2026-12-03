import { ok } from "node:assert";
import { it, describe, before } from "node:test";
import * as z from "zod";
import { type Query, type Cache, Utils } from "supi-core";
import { createTestCommand } from "../test-utils.ts";

describe("overall command structure", async () => {
	const definitions = await import("../../commands/index.js");

	it("imports all commands successfully", () => {
		ok(Array.isArray(definitions.default));
	});

	it("verifies cooldown values", () => {
		const cooldownSchema = z.object({
			Cooldown: z.int().min(0).max(1e6)
		});

		for (const definition of definitions.default) {
			cooldownSchema.parse(definition);
		}
	})

	describe("parses command descriptions successfully", () => {
		before(() => {
			const core = {
				Utils: new Utils(),
				Cache: {
					async getByPrefix () { return []; }
				} as unknown as Cache,
				Query: {
					async getRecordset () { return []; }
				} as unknown as Query
			} satisfies Pick<typeof globalThis.core, "Utils" | "Query" | "Cache">;

			globalThis.core = core as typeof globalThis.core;
		});

		const fauxCommand = createTestCommand();
		for (const definition of definitions.default) {
			const fn = definition.Dynamic_Description;
			if (!fn) {
				continue;
			}

			it(`${definition.Name} passes its description`, async () => {
				const description = await fn.call(fauxCommand, "$");
				ok(Array.isArray(description));
				ok(description.every(i => typeof i === "string"));
			});
		}
	})
});
