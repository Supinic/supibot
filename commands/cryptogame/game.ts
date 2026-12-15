import * as z from "zod";
import { SupiDate, SupiError } from "supi-core";
import type { ResultFailure } from "../../classes/command.ts";

type AssetDefinition = { code: string; price: number };
export const baseAsset = { code: "EUR", price: 1 } as const satisfies AssetDefinition;

const precisionRound = (num: number, precision: number, direction: "ceil" | "floor" | "round" | "trunc") => (
	Number(core.Utils.round(num, precision, { direction }).toPrecision(precision + 1))
);

const getAssetData = async (code: string): Promise<AssetDefinition | null> => {
	const data = await core.Query.getRecordset<AssetDefinition | undefined>(rs => rs
		.select("Code AS code", "Price AS price")
		.from("crypto_game", "Asset")
		.where("Code = %s", code.toUpperCase())
		.single()
		.limit(1)
	);

	return data ?? null;
};

type AssetRow = {
	Code: string;
	Name: string;
	Type: "Currency" | "Cryptocurrency" | "Stock" | "Physical";
	Price: number;
	Baseline: boolean;
	Last_Update: SupiDate;
};
type PortfolioAssetRow = {
	Portfolio: string;
	Asset: string;
	Amount: number;
};
type TransactionRow = {
	UUID: bigint;
	Source_Portfolio: string;
	Source_Asset: string;
	Source_Amount: number;
	Exchange_Rate: number | null;
	Target_Portfolio: string;
	Target_Asset: string;
	Target_Amount: number;
	Transferred: SupiDate;
};
export type CryptoGamePortfolioRow = {
	ID: string;
	Owner: number;
	Created: SupiDate;
	Changed: SupiDate | null;
	Active: boolean;
};

type PortfolioAsset = { code: string; amount: number };
type Portfolio = { ID: string; assets: PortfolioAsset[]; };
export type CryptoGamePortfolio = Portfolio;

export const getPortfolioData = async (identifier: string | number): Promise<Portfolio | null> => {
	const portfolioID = await core.Query.getRecordset<string | undefined>(rs => {
		rs.select("ID")
			.from("crypto_game", "Portfolio")
			.where("Active = %b", true)
			.limit(1)
			.single()
			.flat("ID");

		if (typeof identifier === "number") {
			rs.where("Owner = %n", identifier);
		}
		else {
			rs.where("ID = %s", identifier);
		}

		return rs;
	});

	if (!portfolioID) {
		return null;
	}

	const data = await core.Query.getRecordset<PortfolioAsset[]>(rs => rs
		.select("Asset AS code", "Amount AS amount")
		.from("crypto_game", "Portfolio_Asset")
		.where("Portfolio = %s", portfolioID)
	);

	return {
		ID: portfolioID,
		assets: data.map(i => ({
			code: i.code,
			amount: core.Utils.round(i.amount, 6, { direction: "floor" })
		}))
	};
};

type Args = { asset: AssetDefinition; amount: number | string; };
export const parseArguments = async (inputAmount: string, inputAsset: string): Promise<ResultFailure | Args> => {
	if (!inputAsset) {
		return {
			success: false,
			reply: "No asset provided!"
		};
	}

	const asset = await getAssetData(inputAsset);
	if (!asset) {
		return {
			success: false,
			reply: "Invalid asset provided! Check list: https://supinic.com/crypto-game/asset/list"
		};
	}

	let amount;
	if (!inputAmount) {
		return {
			success: false,
			reply: "No amount provided!"
		};
	}
	else if (inputAmount === "all") {
		amount = "all";
	}
	else if (inputAmount.endsWith("%")) {
		amount = inputAmount.trim();
	}
	else {
		const numeric = Number(inputAmount);
		if (!core.Utils.isValidInteger(numeric, 0)) {
			return {
				success: false,
				reply: `Invalid amount provided!`
			};
		}

		amount = numeric;
	}

	return { amount, asset };
};

export const checkPortfolioAsset = (portfolioData: Portfolio, assetData: AssetDefinition, amount: number) => {
	const asset = portfolioData.assets.find(i => i.code === assetData.code);
	if (!asset) {
		return `You don't have any ${assetData.code}!`;
	}
	else if (asset.amount < amount) {
		return `You don't have enough ${assetData.code}! You have ${asset.amount}, and need ${amount}.`;
	}
	else {
		return true;
	}
};

export const updatePortfolioAsset = async (portfolioInput: Portfolio | string | number, assetData: AssetDefinition, amount: number) => {
	let portfolioData;
	if (typeof portfolioInput === "string" || typeof portfolioInput	=== "number") {
		const portfolio = await getPortfolioData(portfolioInput);
		if (!portfolio) {
			throw new SupiError({
				message: `Assert error: No portfolio with identifier ${portfolioInput} exists`
			});
		}

		portfolioData = portfolio;
	}
	else {
		portfolioData = portfolioInput;
	}

	const targetAsset = portfolioData.assets.find(i => i.code === assetData.code);
	if (!targetAsset) {
		if (amount <= 0) {
			throw new SupiError({
				message: "Invalid operation - no asset, negative amount"
			});
		}

		const row = await core.Query.getRow<PortfolioAssetRow>("crypto_game", "Portfolio_Asset");
		row.setValues({
			Portfolio: portfolioData.ID,
			Asset: assetData.code,
			Amount: amount
		});

		await row.save({ skipLoad: true });
	}
	else {
		if ((targetAsset.amount + amount) < 0) {
			throw new SupiError({
				message: "Invalid operation - asset exists, negative net amount"
			});
		}

		await core.Query.getRecordUpdater(ru => ru
			.update("crypto_game", "Portfolio_Asset")
			.set("Amount", {
				useField: true,
				value: `Amount + ${amount}`
			})
			.where("Portfolio = %s", portfolioData.ID)
			.where("Asset = %s", assetData.code)
		);
	}
};

export const createTransferTransaction = async (
	sourcePortfolio: Portfolio,
	targetPortfolio: Portfolio,
	assetData: AssetDefinition,
	amount: number
): Promise<void> => {
	const row = await core.Query.getRow<TransactionRow>("crypto_game", "Transaction");
	row.setValues({
		Source_Portfolio: sourcePortfolio.ID,
		Source_Asset: assetData.code,
		Source_Amount: amount,
		Exchange_Rate: null,
		Target_Portfolio: targetPortfolio.ID,
		Target_Asset: assetData.code,
		Target_Amount: amount
	});

	await Promise.all([
		row.save({ skipLoad: true }),
		updatePortfolioAsset(sourcePortfolio, assetData, -amount),
		updatePortfolioAsset(targetPortfolio, assetData, amount)
	]);
};

type TransactionDetails = {
	exchangeRate: number;
	sourceAmount: number;
	targetAmount: number;
};
export const createConvertTransaction = async (
	portfolioData: Portfolio,
	sourceAsset: AssetDefinition,
	targetAsset: AssetDefinition,
	rawSourceAmount: number
): Promise<TransactionDetails> => {
	// const sourceAmount = precisionRound(rawSourceAmount, 9, "round");
	const exchangeRate = targetAsset.price / sourceAsset.price;
	const targetAmount = precisionRound(rawSourceAmount / exchangeRate, 6, "round");

	let sourceAmount = precisionRound(targetAmount * exchangeRate, 6, "round");
	const checkAmount = portfolioData.assets.find(i => i.code === sourceAsset.code)?.amount ?? 0;
	if (sourceAmount > checkAmount) {
		sourceAmount = checkAmount;
	}

	const row = await core.Query.getRow<TransactionRow>("crypto_game", "Transaction");
	row.setValues({
		Source_Portfolio: portfolioData.ID,
		Source_Asset: sourceAsset.code,
		Source_Amount: sourceAmount,
		Exchange_Rate: exchangeRate,
		Target_Portfolio: portfolioData.ID,
		Target_Asset: targetAsset.code,
		Target_Amount: targetAmount
	});

	await Promise.all([
		row.save({ skipLoad: true }),
		updatePortfolioAsset(portfolioData, sourceAsset, -sourceAmount),
		updatePortfolioAsset(portfolioData, targetAsset, targetAmount)
	]);

	return {
		exchangeRate,
		sourceAmount,
		targetAmount
	};
};

const IGNORED_ASSETS = new Set(["VEF"]);

const saveAssetPrice = async (code: string, price: number): Promise<void> => {
	const row = await core.Query.getRow<AssetRow>("crypto_game", "Asset");

	await row.load(code.toUpperCase(), true);
	if (!row.loaded) {
		row.values.Code = code.toUpperCase();
	}

	row.values.Price = core.Utils.round(price, 9, { direction: "round" });
	row.values.Last_Update = new SupiDate();

	await row.save({ skipLoad: true });
};

const fixerSchema = z.object({
	rates: z.record(z.string(), z.number().positive())
});
export const updateForexPrices = async () => {
	if (!process.env.API_FIXER_IO) {
		return;
	}

	const response = await core.Got.get("GenericAPI")({
		url: "https://data.fixer.io/api/latest",
		searchParams: {
			access_key: process.env.API_FIXER_IO
		}
	});

	const { rates } = fixerSchema.parse(response.body);
	const promises = Object.entries(rates).map(async ([code, price]) => {
		if (IGNORED_ASSETS.has(code.toUpperCase())) {
			return;
		}

		return saveAssetPrice(code, price);
	});

	await Promise.all(promises);
};

const coinGeckoSchema = z.record(z.string(), z.object({
	eur: z.number().positive()
}));
export const updateCryptoPrices = async () => {
	if (!process.env.API_CRYPTO_GECKO) {
		return;
	}

	const response = await core.Got.get("GenericAPI")({
		url: "https://api.coingecko.com/api/v3/simple/price",
		searchParams: {
			vs_currencies: "EUR",
			symbols: "BTC,XRP,DOGE,ETH,BCH,LTC,EOS,XLM,BNB,USDT,DOT,ADA,LINK,XMR,SHIB"
		},
		headers: {
			"x-cg-demo-api-key": process.env.API_CRYPTO_GECKO
		}
	});

	const prices = coinGeckoSchema.parse(response.body);
	const promises = Object.entries(prices).map(async ([code, obj]) => saveAssetPrice(code, obj.eur));

	await Promise.all(promises);
};

const swissQuoteSchema = z.array(z.object({
	spreadProfilePrices: z.array(z.object({
		bid: z.number().positive()
	})).min(1)
})).min(1);
export const updatePreciousMetalPrices = async () => {
	const silverResponse = await core.Got.get("GenericAPI")({
		url: "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAG/EUR"
	});
	const silverData = swissQuoteSchema.parse(silverResponse.body);
	await saveAssetPrice("XAG", silverData[0].spreadProfilePrices[0].bid);

	const goldResponse = await core.Got.get("GenericAPI")({
		url: "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/EUR"
	});
	const goldData = swissQuoteSchema.parse(goldResponse.body);
	await saveAssetPrice("XAU", goldData[0].spreadProfilePrices[0].bid);
};
