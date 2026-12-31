import { z } from "zod";
import { subscriptionSchema } from "./model";

export const bridgeFields = subscriptionSchema.strict();
export const changes = bridgeFields
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Specify at least one change.");
export const updateRequest = z.strictObject({ expected: bridgeFields, changes });
