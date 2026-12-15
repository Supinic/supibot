import { SubcommandCollection, type SubcommandDefinition } from "../../../classes/command.ts";
import { type CryptoGameCommandShape, type CryptoGameExtraState } from "../index.ts";

const subcommands: SubcommandDefinition[] = [

];

export const CryptoGameSubcommands = new SubcommandCollection<CryptoGameCommandShape, CryptoGameExtraState>("cryptogame", subcommands);
