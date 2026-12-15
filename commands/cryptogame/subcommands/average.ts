import type { CryptoGameSubcommandDefinition } from "../index.ts";

export default {
	name: "register",
	aliases: [],
	title: "Register your portfolio",
	getDescription: (prefix) => [
		`<code>${prefix}cg average</code>`,
		`Fetches the average portfolio value.`
	],
	execute: async () => {
		const average = await core.Query.getRecordset<number | undefined>(rs => rs
			.select("AVG(crypto_game.GET_PORTFOLIO_TOTAL_PRICE(Portfolio.ID)) AS Average")
			.from("crypto_game", "Portfolio")
			.where("Active = %b", true)
			.single()
			.flat("Average")
		);

		if (typeof average !== "number") {
			return {
				success: false,
				reply: "There are no portfolios to create an average from!"
			};
		}

		return {
			success: true,
			reply: `The current average portfolio value is €${core.Utils.round(average, 3)}`
		};
	}
} satisfies CryptoGameSubcommandDefinition;

