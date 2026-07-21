import { router } from "expo-router";
import { errorMessage, isSubscriptionInactive } from "@/lib/api/subscription";

export function handleApiError(err: unknown, fallback: string): string {
  if (isSubscriptionInactive(err)) {
    queueMicrotask(() => {
      router.replace("/access-blocked");
    });
    return "Subscription inactive";
  }
  return errorMessage(err, fallback);
}
