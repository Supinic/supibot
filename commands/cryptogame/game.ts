import { SupiError } from "supi-core";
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

type PortfolioAsset = { code: string; amount: number };
type Portfolio = { ID: number; assets: PortfolioAsset[]; };

export const getPortfolioData = async (identifier: string | number): Promise<Portfolio | null> => {
	const portfolioID = await core.Query.getRecordset<number | undefined>(rs => {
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

export const updatePortfolioAsset = async (portfolioInput: Portfolio | string, assetData: AssetDefinition, amount: number) => {
	let portfolioData;
	if (typeof portfolioInput === "string") {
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

		const row = await core.Query.getRow("crypto_game", "Portfolio_Asset");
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
	const row = await core.Query.getRow("crypto_game", "Transaction");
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

	const row = await core.Query.getRow("crypto_game", "Transaction");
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
