import type { PlanStatus } from "@prisma/client";

/**
 * Default open trial duration (1 full year, well over 2 months).
 * Automatic expiration lockout stays disabled unless ENFORCE_TRIAL_EXPIRY="true",
 * keeping accounts accessible until explicitly suspended ("EXPIRED") by a platform admin.
 */
export const DEFAULT_TRIAL_DURATION_DAYS = 365;

export function getTrialDurationDays(): number {
  const configured = Number(process.env.TRIAL_DURATION_DAYS);
  if (Number.isFinite(configured) && configured > 0) {
    return configured;
  }
  return DEFAULT_TRIAL_DURATION_DAYS;
}

export function getDefaultTrialEndsAt(fromMs: number = Date.now()): Date {
  return new Date(fromMs + getTrialDurationDays() * 24 * 60 * 60 * 1000);
}

export function isTrialAutoExpiryEnabled(): boolean {
  return process.env.ENFORCE_TRIAL_EXPIRY === "true";
}

export function isSubscriptionExpired(
  planStatus: PlanStatus | string | null | undefined,
  trialEndsAt?: string | Date | null
): boolean {
  if (planStatus === "EXPIRED") {
    return true;
  }

  if (!isTrialAutoExpiryEnabled()) {
    return false;
  }

  if (planStatus === "TRIAL" && trialEndsAt) {
    const expiryMs =
      trialEndsAt instanceof Date
        ? trialEndsAt.getTime()
        : Date.parse(trialEndsAt);
    if (!Number.isNaN(expiryMs) && Date.now() > expiryMs) {
      return true;
    }
  }

  return false;
}
