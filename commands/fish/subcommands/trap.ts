import { SupiDate } from "supi-core";
import { randomInt } from "../../../utils/command-utils.ts";
import { addFish, addJunk, getInitialStats, rollCatch, saveData, type FishingData } from "./fishing-utils.js";
import type { FishSubcommandDefinition } from "../index.ts";

const FISHING_TRIP_STATIC_DURATION = 36e5; // 1 hour
const FISH_SUCCESS_DELAY_MIN = 30;

type Trap = Required<NonNullable<FishingData["trap"]>>;

const createActiveTrap = (start: number, duration: number): Trap => ({
	active: true,
	start,
	end: start + duration,
	duration
});
const createInactiveTrap = (): Trap => ({
	active: false,
	start: 0,
	end: 0,
	duration: 0
});
const formatCatch = (fishAmount: number, results: readonly string[]): string => {
	if (results.length === 0) {
		return `You drag the traps out of the water... and find that there is nothing at all...!`;
	}
	else if (fishAmount === 0) {
		return `You drag the traps out of the water... and find a bunch of junk. ${results.join("")}`;
	}
	else {
		return `You drag the traps out of the water... and you spot some fish! ${results.join("")}`;
	}
};

export default {
	name: "trap",
	aliases: ["net", "trawl"],
	title: "Set up fishing traps",
	description: [
		`<code>$fish trap</code>`,
		"Lay down a bunch of fishing traps to catch fish for you.",
		"You can then come back after 1 hour to see what you got waiting for you!",
		"Beware! You cannot go regular fishing while your traps are set! You would be disturbing the catch.",
		"",

		`<code>$fish trap cancel</code>`,
		"If you have set up your fishing traps and don't want to continue, you can reel them back in with this command.",
		"Be warned though, you won't get any catch by removing them early!",
		"",

		`<code>$fish trap reset</code>`,
		"If your traps are set up and ready to be fetched, this will retrieve them and immediately put them back.",
		"This is a QoL feature as it saves you one more command usage!"
	],
	execute: async ({ context }, operation) => {
		let whisperOnFailure = false;
		if (context.channel) {
			const fishConfig = await context.channel.getDataProperty("fishConfig") ?? {};
			whisperOnFailure = Boolean(fishConfig.whisperOnFailure);
		}

		const fishData = await context.user.getDataProperty("fishData") ?? getInitialStats();
		const trap = fishData.trap ?? createInactiveTrap();

		fishData.lifetime.trap ??= {
			times: 0,
			timeSpent: 0,
			bestFishCatch: 0,
			cancelled: 0
		};
		const lifetime = fishData.lifetime.trap;

		const now = SupiDate.now();
		if (fishData.readyTimestamp !== 0 && now < fishData.readyTimestamp) {
			return {
				replyWithPrivateMessage: whisperOnFailure,
				success: false,
				reply: `Hol' up partner! You can go set up your fishing traps ${core.Utils.timeDelta(fishData.readyTimestamp)}!`
			};
		}

		if (operation === "cancel") {
			if (!trap.active) {
				return {
					replyWithPrivateMessage: whisperOnFailure,
					success: false,
					reply: `You cannot cancel your fishing traps as you don't have them set up!`
				};
			}

			fishData.trap = createInactiveTrap();
			lifetime.cancelled++;
			await saveData(context.user, fishData);

			return {
				reply: `You have successfully retrieved your traps before they filled up. You don't get any junk or fish.`
			};
		}

		let retrieveReply: string | null = null;
		if (trap.active) {
			const end = trap.end ?? 0;
			if (now < end) {
				const delta = core.Utils.timeDelta(end);
				return {
					replyWithPrivateMessage: whisperOnFailure,
					success: false,
					reply: core.Utils.tag.trim `
						Your traps are not fully loaded yet! They will be ready to harvest ${delta}.
						If you wish to get rid of them immediately, use "$fish trap cancel",
						but you will not get any catch from your traps.
					`
				};
			}

			const duration = trap.duration ?? 0;
			const randomEfficiencyPercentage = randomInt(75, 90) / 100;
			const rolls = Math.floor(duration / 60e3 * randomEfficiencyPercentage);

			let fishAmount = 0;
			const results: string[] = [];
			for (let i = 0; i < rolls; i++) {
				const item = rollCatch();
				if (!item.catch) {
					continue;
				}

				if (item.type === "fish" && i < (rolls - FISH_SUCCESS_DELAY_MIN)) { // Still "eligible" to catch a fish
					fishAmount++;
					i += FISH_SUCCESS_DELAY_MIN; // "Lose" equivalent of 30 minutes fishing time

					addFish(fishData, item.catch.name);
					results.push(item.catch.name);
				}
				else if (item.type === "junk") {
					addJunk(fishData, item.catch.name);
					results.push(item.catch.name);
				}
			}

			lifetime.times++;
			lifetime.timeSpent += duration;
			if (fishAmount > lifetime.bestFishCatch) {
				lifetime.bestFishCatch = fishAmount;
			}

			fishData.trap = createInactiveTrap();

			await saveData(context.user, fishData);
			retrieveReply = formatCatch(fishAmount, results);

			if (operation !== "reset") {
				return { reply: retrieveReply };
			}
		}

		const newTrap = createActiveTrap(SupiDate.now(), FISHING_TRIP_STATIC_DURATION);
		fishData.trap = newTrap;

		await saveData(context.user, fishData);

		const end = core.Utils.timeDelta(newTrap.end, true);
		const emote = await context.getBestAvailableEmote(["PauseChamp"], "⌛");
		const setupReply = `You have laid your fishing traps. Now we wait... ${emote} You can check them in about ${end}.`;

		return {
			success: true,
			reply: (retrieveReply === null) ? setupReply : `${retrieveReply} ${setupReply}`
		};
	}
} satisfies FishSubcommandDefinition;
