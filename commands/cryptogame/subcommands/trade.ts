import type { CryptoGameSubcommandDefinition } from "../index.ts";
import { baseAsset, checkPortfolioAsset, createConvertTransaction, parseArguments } from "../game.ts";
import { isResultFailure } from "../../../classes/command.ts";

export default {
	name: "trade",
	aliases: ["buy", "sell"],
	title: "Buy and sell assets",
	getDescription: (prefix) => [
		`<code>${prefix}cg buy (amount) (asset)</code>`,
		`<code>${prefix}cg buy 1 BTC</code>`,
		"Exchanges an equivalent amount of euros for however many of another asset you selected.",
		"",

		`<code>${prefix}cg sell (amount) (asset)</code>`,
		`<code>${prefix}cg sell 100 DOGE</code>`,
		"Exchanges an equivalent amount of whatever asset you selected back to euros.",
		"",

		`<code>${prefix}cg buy all (asset)</code>`,
		`<code>${prefix}cg sell all (asset)</code>`,
		"You can use the key word \"all\" to exchange all of the asset you have, instead of specifying an amount.",
		"",

		`<code>${prefix}cg buy 50% (asset)</code>`,
		`<code>${prefix}cg sell 12.5% (asset)</code>`,
		"You can use the percent symbol to buy/sell a relative amount of a given asset, instead of specifying an amount."
	],
	execute: async ({ portfolio }, type, inputAmount, inputAsset) => {
		if (!portfolio) {
			return {
				success: false,
				reply: `You don't have a portfolio set up! Use $cg register to create one.`
			};
		}

		const data = await parseArguments(inputAmount, inputAsset);
		if (isResultFailure(data)) {
			return {
				success: false,
				reply: `${data.reply} -- Use $cg ${type} (amount) (asset)`
			};
		}

		const { asset, amount } = data;
		let sourceAsset = baseAsset;
		let targetAsset = asset;
		let sourceAmount: number;

		if (type === "sell") {
			sourceAsset = asset;
			targetAsset = baseAsset;
		}

		if (amount === "all") {
			sourceAmount = portfolio.assets.find(i => i.code === sourceAsset.code)?.amount ?? 0;
		}
		else if (typeof amount === "string") {
			const percent = Number(amount.replace("%", ""));
			if (!Number.isFinite(percent)) {
				return {
					success: false,
					reply: `Invalid percentage provided!`
				};
			}

			const asset = portfolio.assets.find(i => i.code === sourceAsset.code);
			if (!asset) {
				return {
					success: false,
					reply: `You don't have any ${sourceAsset.code}!`
				};
			}

			const multiplier = core.Utils.round(percent * 0.01, 4);
			sourceAmount = asset.amount * multiplier;
		}
		else {
			sourceAmount = amount * targetAsset.price;
		}

		if (sourceAsset.code === targetAsset.code) {
			return {
				success: false,
				reply: `You can't trade from and to the same currency!`
			};
		}
		if (sourceAmount === 0) {
			return {
				success: false,
				reply: `You can't ${type} 0 of any asset!`
			};
		}

		const assetCheck = checkPortfolioAsset(portfolio, sourceAsset, sourceAmount);
		if (assetCheck !== true) {
			return {
				success: false,
				reply: assetCheck
			};
		}

		const result = await createConvertTransaction(portfolio, sourceAsset, targetAsset, sourceAmount);
		return {
			reply: core.Utils.tag.trim `
				You successfully traded
				${result.sourceAmount} ${sourceAsset.code}
				for
				${result.targetAmount} ${targetAsset.code}.
			`
		};
	}
} satisfies CryptoGameSubcommandDefinition;
