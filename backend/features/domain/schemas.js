import { z } from "zod";
import { object, short, string } from "./core.js";

export const intakeSchema = z.object({
  submissionKey: z.string().uuid().optional(),
  title: short,
  narrative: short.or(string.min(5)),
  objective: string.default(""),
  categories: z.array(short).max(12).default(["Unclassified"]),
  location: string.default(""),
  language: string.default("English"),
  mode: z.enum(["remote", "in-person", "either"]).default("remote"),
  service: string.default("Advice and review"),
  urgency: string.default("Needs review"),
  parties: z.union([string, z.array(object)]).default(""),
  events: z.union([string, z.array(object)]).default(""),
  existingCase: z.union([z.boolean(), string, object]).default(false),
  existingAdvocate: z.union([z.boolean(), string, object]).default(false),
  consent: z.literal(true),
  extensions: object.default({}),
  actionsTaken: string.optional(),
  budget: z.number().int().nonnegative().optional(),
  forum: string.optional(),
  jurisdiction: string.optional(),
});
