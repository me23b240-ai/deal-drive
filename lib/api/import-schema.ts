import { z } from "zod";
import { CHANNELS } from "@/lib/domain/channels";

const opt = (max: number) => z.string().max(max).nullish().transform((v) => (v && v.trim() ? v.trim() : null));

export const rowSchema = z.object({
  company: z.string().min(1, "Missing company name.").max(200),
  contactName: opt(200),
  role: opt(200),
  email: opt(200),
  phone: opt(50),
  linkedinUrl: opt(500),
  sector: opt(100),
  channel: z.enum(CHANNELS).nullish().transform((v) => v ?? null),
  tier: z.enum(["large", "medium", "small"]).nullish().transform((v) => v ?? null),
  approxAmountInr: z.number().nonnegative().nullish().transform((v) => v ?? null),
  status: z.enum(["to_contact", "send_mail"]),
  notes: opt(2000),
});