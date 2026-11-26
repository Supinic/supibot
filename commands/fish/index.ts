import { declare, type CommandDefinition, type SubcommandDefinition } from "../../classes/command.ts";
import { FishSubcommands } from "./subcommands/index.ts";

const FISH_PARAMS = [{ name: "skipStory", type: "boolean" }] as const;
export type FishCommandShape = CommandDefinition<typeof FISH_PARAMS>;
export type FishSubcommandDefinition = SubcommandDefinition<FishCommandShape>;

export default declare({
	Name: "fish",
	Aliases: [],
	Cooldown: 5000,
	Description: "Go fishing! Supports multiple subcommands - check those out in the full command description.",
	Flags: ["mention", "pipe"],
	Params: FISH_PARAMS,
	Whitelist_Response: null,
	Code: (async function fish (context, ...args) {
		const [subcommandName, ...rest] = args;

		const subcommand = FishSubcommands.get(subcommandName);
		if (subcommand) {
			return await subcommand.execute.call(this, { context }, ...rest);
		}
		else {
			const defaultSubcommand = FishSubcommands.default;
			return await defaultSubcommand.execute.call(this, { context }, subcommandName, ...rest);
		}
	}),
	Dynamic_Description: (async function () {
		const description = await FishSubcommands.createDescription();
		return [
			"<h4>The fishing minigame</h4>",
			"",

			...description,
			"",

			"This command only exists as a collaborative effort of the following amazing people:",
			core.Utils.tag.trim `
				<ul>
					<li><code>techno_______ (2547techno)</code></li> 
						Original alias creator. Basically re-created a StreamElements command within Supibot.
					    Full story: https://i.imgur.com/6ubSZHV.png
					<li><code>brin____ (brian6932)</code></li> 
						Code cleanup and addition of basic features.
					<li><code>futurecreep</code></li> 
						Added bait and cooldowns to prevent abuse.
					<li><code>chusnek</code></li>
					    Added GPT interaction to create stories when you catch a fish.
				</ul>
			`
		];
	})
});
