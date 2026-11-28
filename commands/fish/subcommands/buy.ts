import type { FishSubcommandDefinition } from "../index.ts";

export default {
	name: "buy",
	title: "Buy stuff from the store",
	aliases: [],
	description: [
		`<code>$fish buy</code>`,
		"Does nothing at the moment."
	],
	execute: () => ({
		success: true,
		reply: "There isn't anything you can buy at the fishing gear shop... yet."
	})
} satisfies FishSubcommandDefinition;
