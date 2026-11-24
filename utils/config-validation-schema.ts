/* eslint-disable newline-per-chained-call */
import * as z from "zod";

import { BasePlatformConfigSchema } from "../platforms/schema.ts";
const PlatformConfigSchema = BasePlatformConfigSchema.extend({
	type: z.string()
});

const port = z.int().positive().max(65536);
const loggingObject = z.object({
	enabled: z.boolean(),
	cron: z.string().optional()
});

const moduleBase = (name: string) => z.object({
	disableAll: z.boolean().optional(),
	blacklist: z.array(z.string()),
	whitelist: z.array(z.string())
}).refine(
	({ blacklist, whitelist }) => (
		(blacklist.length === 0 && whitelist.length === 0)
		|| (blacklist.length === 0) !== (whitelist.length === 0)
	),
	{
		error: "The lists must be either both empty, or only one filled",
		path: [name]
	}
);
const rustlogInstances = z.record(z.string(), z.object({
	default: z.boolean().optional(),
	url: z.string()
}));

export const ConfigSchema = z.strictObject({
	usageGuide: z.unknown().optional(),
	basePath: z.string(),
	responses: z.strictObject({
		defaultBanphrase: z.string(),
		commandErrorResponse: z.string()
	}),
	shutdownTimeout: z.int().positive().optional(),
	values: z.strictObject({
		pendingCommandTimeout: z.int().positive(),
		pajbotBanphraseRequestTimeout: z.int().positive(),
		commandCodeUrlPrefix: z.string(),
		commandDetailUrlPrefix: z.string(),
		maxIncomingActiveReminders: z.int().positive(),
		maxOutgoingActiveReminders: z.int().positive(),
		maxIncomingScheduledReminders: z.int().positive(),
		maxOutgoingScheduledReminders: z.int().positive(),
		userAdditionHighLoadThreshold: z.int().positive(),
		userAdditionCriticalLoadThreshold: z.int().positive(),
		massPingBanphraseThreshold: z.int().positive()
	}).superRefine((data, context) => {
		if (data.userAdditionHighLoadThreshold >= data.userAdditionCriticalLoadThreshold) {
			context.addIssue({
				code: "custom",
				message: "High load threshold must be lower than critical load threshold`",
				path: ["userAdditionHighLoadThreshold"]
			});
		}
	}),
	local: z.object({
		epalAudioChannels: z.array(z.int().positive()).optional().nullable(),
		listenerAddress: z.string().optional().nullable(),
		listenerPort: port.optional().nullable(),
		ttsVolume: z.int().min(0).max(8).optional().nullable(),
		ttsLengthLimit: z.int().positive().optional().nullable(),
		ttsListUrl: z.string().optional().nullable(),
		playsoundListUrl: z.string().optional().nullable()
	}).optional(),
	api: z.strictObject({
		secure: z.boolean().nullish(),
		port: port.optional().nullable()
	}).optional(),
	rustlog: z.strictObject({
		instances: rustlogInstances.superRefine((data, context) => {
			let defaultInstances = 0;
			const instances = Object.values(data);
			for (const instance of instances) {
				if (instance.default) {
					defaultInstances++;
				}
			}

			if (instances.length !== 0 && defaultInstances !== 1) {
				context.addIssue({
					code: "custom",
					message: "The object of Rustlog instances must have exactly one default instance",
					path: ["rustlog"]
				});
			}
		})
	}),
	logging: z.strictObject({
		messages: loggingObject.extend({
			warnLimit: z.int().min(1).max(100_000).nullish()
		}),
		commands: loggingObject,
		lastSeen: loggingObject
	}),
	modules: z.strictObject({
		banphrases: z.unknown(),
		"chat-modules": moduleBase("chat-modules").safeExtend({
			"link-gatherer": z.object({
				providers: z.array(z.object({
					name: z.string(),
					hostnames: z.array(z.string()).min(1),
					slugPattern: z.string(),
					extensions: z.array(z.string().lowercase()),
					formatParameter: z.string().optional()
				}))
			}).nullish()
		}),
		commands: moduleBase("commands").safeExtend({
			prefix: z.string(),
			bannedCombinations: z.array(
				z.array(z.string())
			).optional()
		}),
		crons: moduleBase("crons"),
		gots: moduleBase("gots").safeExtend({
			defaultUserAgent: z.string()
		})
	}),
	platforms: z.array(PlatformConfigSchema)
} satisfies z.ZodRawShape);
export type ConfigSchemaType = z.infer<typeof ConfigSchema>;
