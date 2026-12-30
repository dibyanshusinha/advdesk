/**
 * What an advocate answers a request with: a private estimate for one client. It is never
 * published, compared by price or ranked. A fee may not depend on the result (Bar Council
 * of India Rules, Part VI, Chapter II, rule 20), so the advocate confirms that it does not.
 */
import { z } from "zod";
import { maskContact } from "../../../frontend/src/shared/mask.js";
import { line } from "./profile.js";

const MAX_FEE = 10_000_000;
const masked = (label, max) => line(label, max).transform(maskContact);

export const proposalSchema = z
  .strictObject({
    approach: masked("How you would handle the case", 1000),
    // Whole rupees.
    fee: z
      .number({ error: "Enter your fee in rupees." })
      .int("Enter the fee in whole rupees.")
      .min(1, "Enter your fee in rupees.")
      .max(MAX_FEE, "Enter a smaller fee."),
    covers: masked("What the fee covers", 300),
    otherCosts: masked("Other costs", 300),
    time: masked("The time it may take", 150),
    fair: z.literal(
      true,
      "Confirm that the fee does not depend on the result.",
    ),
  })
  .transform(({ fair: _confirmed, ...proposal }) => proposal);
