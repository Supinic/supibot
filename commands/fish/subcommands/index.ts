import { SubcommandCollection } from "../../../classes/command.ts";
import type { FishCommandShape, FishSubcommandDefinition } from "../index.ts";

import BuySubcommand from "./buy.ts";
import ConfigSubcommand from "./config.ts";
import FishSubcommand from "./fish.ts";
import LeaderboardSubcommand from "./leaderboard.ts";
import SellSubcommand from "./sell.ts";
import ShowSubcommand from "./show.ts";
import StatsSubcommand from "./stats.ts";
import TrapSubcommand from "./trap.ts";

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
