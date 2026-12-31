"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  createSubscription,
  updateSubscription,
  deleteSubscription,
  updateProfile,
  MissingSubscription,
} from "@/server/subscriptions";
import type { SubscriptionInput, Profile } from "@/lib/model";

async function mutate(operation: () => Promise<unknown>) {
  try {
    await operation();
  } catch (error) {
    if (error instanceof ZodError)
      return { error: "Check the " + error.issues[0].path.join(" ") + " field and try again." };
    if (error instanceof MissingSubscription)
      return { error: "This subscription no longer exists. Refresh to see the latest changes." };
    console.error(error);
    return { error: "Unable to save changes. Please try again." };
  }
  revalidatePath("/", "layout");
  return { error: null };
}

export async function saveSubscription(id: string | undefined, input: SubscriptionInput) {
  return mutate(() => (id ? updateSubscription(id, input) : createSubscription(input)));
}

export async function removeSubscription(id: string) {
  return mutate(() => deleteSubscription(id));
}

export async function saveProfile(input: Profile) {
  return mutate(() => updateProfile(input));
}
