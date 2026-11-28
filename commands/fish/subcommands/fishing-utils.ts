import { SupiError } from "supi-core";
import { randomInt } from "../../../utils/command-utils.ts";
import type { Context } from "../../../classes/command.ts";
import type User from "../../../classes/user.ts";

export type FishingData = {
	removedFromLeaderboards?: true | null;
	catch: {
		luckyStreak: number;
		dryStreak: number;
		types: Partial<Record<CatchEmoji, number>>;
		fish: number;
		junk?: number;
	};
	readyTimestamp: number;
	coins: number;
	trap?: {
		active?: boolean;
		start?: number;
		end?: number;
		duration?: number;
	};
	lifetime: {
		fish: number;
		coins: number;
		sold: number;
		baitUsed: number;
		attempts: number;
		dryStreak: number;
		luckyStreak: number;
		maxFishSize: number;
		maxFishType: string | null;
		junk?: number | null;
		trap?: {
			times: number;
			timeSpent: number;
			bestFishCatch: number;
			cancelled: number;
		};
		scrapped?: number;
	};
};
export type UnsafeFishingData = Omit<FishingData, "catch" | "lifetime"> & {
	catch: Partial<FishingData["catch"]>;
	lifetime: Partial<FishingData["lifetime"]>;
};

export type FishDiscordReactionType = "none" | "all" | "fail-only";

const DEFAULT_FISHING_DATA = {
	catch: {
		luckyStreak: 0,
		dryStreak: 0,
		fish: 0,
		types: {}
	},
	trap: {
		active: false,
		start: 0,
		end: 0,
		duration: 0
	},
	readyTimestamp: 0,
	coins: 0,
	lifetime: {
		fish: 0,
		coins: 0,
		sold: 0,
		baitUsed: 0,
		attempts: 0,
		dryStreak: 0,
		luckyStreak: 0,
		maxFishSize: 0,
		maxFishType: null,
		trap: {
			times: 0,
			timeSpent: 0,
			bestFishCatch: 0,
			cancelled: 0
		}
	}
} satisfies FishingData;

export const baitTypes = [
	{
		emoji: "🪱",
		name: "worm",
		price: 2,
		roll: 16
	},
	{
		emoji: "🪰",
		name: "fly",
		price: 5,
		roll: 14
	},
	{
		emoji: "🦗",
		name: "cricket",
		price: 8,
		roll: 12
	}
];

type CatchType = (typeof itemTypeDefinitions)[number]["name"];
type CatchItem <T extends string = CatchEmoji> = {
	name: T;
	sellable: boolean;
	type: CatchType;
	price: number;
	weight: number;
	size: boolean;
};
type FishCatchItem = CatchItem & { type: "fish"; };

const ITEM_TYPES = [
	{
		name: "🥫",
		sellable: true,
		size: false,
		type: "junk",
		price: 8,
		weight: 25
	},
	{
		name: "💀",
		sellable: true,
		size: false,
		type: "junk",
		price: 5,
		weight: 10
	},
	{
		name: "🥾",
		sellable: true,
		size: false,
		type: "junk",
		price: 20,
		weight: 5
	},
	{
		name: "🌿",
		sellable: true,
		size: false,
		type: "junk",
		price: 2,
		weight: 200
	},
	{
		name: "🍂",
		sellable: true,
		size: false,
		type: "junk",
		price: 1,
		weight: 100
	},
	{
		name: "🧦",
		sellable: true,
		size: false,
		type: "junk",
		price: 5,
		weight: 50
	},
	{
		name: "🦂",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🦑",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🦐",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🦞",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🦀",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐡",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐠",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐟",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐬",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐳",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐋",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🦈",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐊",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐸",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐢",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐙",
		sellable: true,
		size: true,
		type: "fish",
		price: 50,
		weight: 1
	},
	{
		name: "🐚",
		sellable: true,
		size: false,
		type: "fish",
		price: 50,
		weight: 1
	}
] as const satisfies readonly CatchItem<string>[];
type CatchEmoji = (typeof ITEM_TYPES)[number]["name"];

export const itemTypes: readonly CatchItem[] = ITEM_TYPES;
export const catchEmojis: ReadonlySet<string> = new Set(itemTypes.map(i => i.name));
export const isCatchEmoji = (input: string): input is CatchEmoji => catchEmojis.has(input);

export const itemTypeDefinitions = [
	{
		name: "fish",
		description: "fish"
	},
	{
		name: "junk",
		description: "pieces of junk"
	}
] as const;

export const getInitialStats = (): FishingData => structuredClone(DEFAULT_FISHING_DATA);

const failureEmotes = [
	`PoroSad`,
	`peepoSad`,
	`SadLain`,
	`Sadeg`,
	`Sadge`,
	`SadgeCry`,
	`SadCat`,
	`FeelsBadMan`,
	`RAGEY`,
	`docnotL`,
	`ReallyMad`,
	`PunOko`,
	`SirMad`,
	`SirSad`,
	`KannaCry`,
	`RemCry`,
	`catCry`,
	`PepeHands`,
	`Madge`,
	`reeferSad`,
	`sadE`,
	`NotLikeThis`,
	`NLT`,
	`FailFish`,
	`SAJ`,
	`SAJI`
];
const successEmotes = [
	`SUGOI`,
	`LETSGO`,
	`PagMan`,
	`PAGLADA`,
	`PAGGING`,
	`PagBounce`,
	`PagChomp`,
	`PogU`,
	`Pog`,
	`PogChamp`,
	`WakuWaku`,
	`sheCrazy`,
	`heCrazy`,
	`WICKED`,
	`FeelsStrongMan`,
	`MUGA`,
	`Wowee`,
	`PogBones`,
	`peepoPog`,
	`peepoPag`,
	`Shockisu`
];

export const getEmote = async (context: Context, type: "success" | "failure"): Promise<string> => {
	const list = (type === "success") ? successEmotes : failureEmotes;
	const fallback = (type === "success") ? "😃" : "😔";

	return await context.getBestAvailableEmote(list, fallback, { shuffle: true });
};

export function getWeightedCatch (type: "junk"): CatchItem;
export function getWeightedCatch (type: "fish"): FishCatchItem;
export function getWeightedCatch (type: CatchType): CatchItem {
	const applicableItems = itemTypes.filter(i => i.type === type);
	const totalWeight = applicableItems.reduce((acc, cur) => acc + cur.weight, 0);

	let indexedWeight = 0;
	const roll = randomInt(1, totalWeight);
	for (const item of applicableItems) {
		indexedWeight += item.weight;

		if (roll <= indexedWeight) {
			return item;
		}
	}

	throw new Error("Invalid weighted roll result");
}

const catchMessages = {
	fish: [],
	junk: [
		"Oops! You snagged something that's better off in the garbage.",
		"Oh dear, it looks like you've reeled in some unwanted clutter.",
		"It seems luck wasn't on your side this time. You caught a piece of junk.",
		"You've landed a piece of useless debris.",
		"You pull up something disappointing.",
		"Ah... just another item for the scrap heap.",
		"Wow! Would you look at that! ...nevermind, it's just junk.",
		"Your line gets tangled up in some junk."
	]
} as const;

export const getCatchMessage = (type: CatchType): string => core.Utils.randArray(catchMessages[type]);

type CatchRoll =
	| { catch: CatchItem; type: CatchType; }
	| { catch: null; type: "nothing"; };

export const rollCatch = (bait: string | null = null): CatchRoll => {
	let odds = 20;
	if (bait) {
		const baitData = baitTypes.find(i => i.emoji === bait || i.name === bait);
		if (!baitData) {
			throw new SupiError({
				message: "Invalid bait type provided",
				args: { bait }
			});
		}

		odds = baitData.roll;
	}

	const roll = randomInt(1, odds);
	if (roll === 1) {
		return {
			catch: getWeightedCatch("fish"),
			type: "fish"
		};
	}
	else {
		const roll = randomInt(1, 4);
		if (roll === 1) {
			return {
				catch: getWeightedCatch("junk"),
				type: "junk"
			};
		}
		else {
			return {
				catch: null,
				type: "nothing"
			};
		}
	}
};

export const addFish = (fishData: UnsafeFishingData, emoji: CatchEmoji): void => {
	fishData.catch.fish = (fishData.catch.fish ?? 0) + 1;
	fishData.lifetime.fish = (fishData.lifetime.fish ?? 0) + 1;

	fishData.catch.types ??= {};
	fishData.catch.types[emoji] = (fishData.catch.types[emoji] ?? 0) + 1;
};

export const addJunk = (fishData: UnsafeFishingData, emoji: CatchEmoji): void => {
	fishData.catch.junk = (fishData.catch.junk ?? 0) + 1;
	fishData.lifetime.junk = (fishData.lifetime.junk ?? 0) + 1;

	fishData.catch.types ??= {};
	fishData.catch.types[emoji] = (fishData.catch.types[emoji] ?? 0) + 1;
};

export const saveData = async (user: User, data: FishingData): Promise<void> => {
	await user.setDataProperty("fishData", data);
};

export const hasFishedBefore = (fishData: UnsafeFishingData | null): boolean => {
	if (!fishData) {
		return false;
	}

	const fishAttempts = fishData.lifetime.attempts ?? 0;
	const trapAttempts = fishData.lifetime.trap?.times ?? 0;
	return (fishAttempts > 0 || trapAttempts > 0);
};

export const COIN_EMOJI = "🪙";

export default {
	COIN_EMOJI,
	baitTypes,
	itemTypeDefinitions,
	addFish,
	addJunk,
	getCatchMessage,
	getEmote,
	getInitialStats,
	getWeightedCatch,
	hasFishedBefore,
	rollCatch,
	saveData,
	itemTypes
};
