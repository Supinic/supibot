import { SubcommandCollection } from "../../../classes/command.ts";
import type { FishCommandShape, FishSubcommandDefinition } from "../index.ts";

import BuySubcommand from "./buy.js";
import ConfigSubcommand from "./config.js";
import FishSubcommand from "./fish.js";
import LeaderboardSubcommand from "./leaderboard.ts";
import SellSubcommand from "./sell.js";
import ShowSubcommand from "./show.js";
import StatsSubcommand from "./stats.js";
import TrapSubcommand from "./trap.js";

const subcommands: FishSubcommandDefinition[] = [
	BuySubcommand,
	ConfigSubcommand,
	FishSubcommand,
	LeaderboardSubcommand,
	SellSubcommand,
	ShowSubcommand,
	StatsSubcommand,
	TrapSubcommand
];

export const FishSubcommands = new SubcommandCollection<FishCommandShape>("fish", subcommands);
