import { SubcommandCollection } from "../../../classes/command.ts";
import type { CryptoGameCommandShape, CryptoGameExtraState, CryptoGameSubcommandDefinition } from "../index.ts";

import AverageSubcommand from "./average.ts";
import RegisterSubcommand from "./register.ts";

const subcommands: CryptoGameSubcommandDefinition[] = [
	AverageSubcommand,
	RegisterSubcommand
];

export const CryptoGameSubcommands = new SubcommandCollection<CryptoGameCommandShape, CryptoGameExtraState>("cryptogame", subcommands);
