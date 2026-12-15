import { baseAsset, type CryptoGamePortfolioRow, updatePortfolioAsset } from "../game.ts";
import type { CryptoGameSubcommandDefinition } from "../index.ts";

export default {
	name: "register",
	aliases: [],
	title: "Register your portfolio",
	getDescription: (prefix) => [
		`<code>${prefix}cg register</code>`,
		"Registers you for the game, establishing your portfolio with 1000 EUR."
	],
	execute: async ({ context, portfolio }) => {
		if (portfolio) {
			return {
				success: false,
				reply: "You already registered for a portfolio!"
			};
		}

		const portfolioRow = await core.Query.getRow<CryptoGamePortfolioRow>("crypto_game", "Portfolio");
		portfolioRow.values.Owner = context.user.ID;

		await portfolioRow.save();
		await updatePortfolioAsset(portfolioRow.values.ID, baseAsset, 1000);

		return {
			success: true,
			reply: `Your portfolio was established. You now have the equivalent of 1000 EUR at your disposal to invest.`
		};
	}
} satisfies CryptoGameSubcommandDefinition;
