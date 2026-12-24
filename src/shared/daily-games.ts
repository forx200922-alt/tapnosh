import { dayNumber } from "./time";
import { haversineMeters } from "./geo";
import {
  SPIN_LOCATION_MAX_ACCURACY_METERS,
  WHEEL_MAX_REAL_PRIZES,
  WHEEL_SLOT_COUNT,
  SPIN_REAL_PRIZE_WEIGHT_WARNING_PERCENT,
} from "./constants";

export type LocationResult = "ok" | "imprecise" | "too_far";

export function checkLocation(
  restaurant: { lat: number | null; lng: number | null; radiusM: number },
  lat: number,
  lng: number,
  accuracyM: number,
): LocationResult {
  if (restaurant.lat === null || restaurant.lng === null) return "too_far";
  if (accuracyM > SPIN_LOCATION_MAX_ACCURACY_METERS) return "imprecise";
  return haversineMeters(restaurant.lat, restaurant.lng, lat, lng) > restaurant.radiusM ? "too_far" : "ok";
}

export type WheelPrize = { id: string; name: string; isTryAgain: boolean };
export type WheelSegment = { prizeId: string; label: string };

export function realPrizeProbabilityPercent(prizes: readonly { weight: number; isTryAgain: boolean }[]): number {
  const totalWeight = prizes.reduce((total, prize) => total + prize.weight, 0);
  if (totalWeight <= 0) return 0;
  const realWeight = prizes.reduce((total, prize) => total + (prize.isTryAgain ? 0 : prize.weight), 0);
  return (realWeight / totalWeight) * 100;
}

export function shouldWarnRealPrizeProbability(prizes: readonly { weight: number; isTryAgain: boolean }[]): boolean {
  return realPrizeProbabilityPercent(prizes) > SPIN_REAL_PRIZE_WEIGHT_WARNING_PERCENT;
}

export function buildWheel(prizes: readonly WheelPrize[], winningPrizeId: string): { segments: WheelSegment[]; winningIndex: number } {
  const real = prizes.filter((prize) => !prize.isTryAgain);
  const retry = prizes.find((prize) => prize.isTryAgain);
  if (real.length > WHEEL_MAX_REAL_PRIZES || retry === undefined || !prizes.some(({ id }) => id === winningPrizeId)) {
    throw new RangeError("wheel prizes are invalid");
  }
  const segments = Array.from({ length: WHEEL_SLOT_COUNT }, (_, index) => {
    const prize = index % 2 === 0 ? real[index / 2] : retry;
    const selected = prize ?? retry;
    return { prizeId: selected.id, label: selected.name };
  });
  const winningIndex = segments.findIndex(({ prizeId }) => prizeId === winningPrizeId);
  if (winningIndex < 0) throw new RangeError("winning prize is not represented on the wheel");
  return { segments, winningIndex };
}

export type StreakState = { current: number; best: number; lastCountedDay: string | null };

export function advanceStreak(state: StreakState, today: string, maxGapDays: number): StreakState {
  const todayNumber = dayNumber(today);
  if (state.lastCountedDay === today) return state;
  const gap = state.lastCountedDay === null ? Number.POSITIVE_INFINITY : todayNumber - dayNumber(state.lastCountedDay);
  const current = state.lastCountedDay === null || gap > maxGapDays || gap < 1 ? 1 : state.current + 1;
  return { current, best: Math.max(state.best, current), lastCountedDay: today };
}

export type VoucherStatus = "valid" | "redeemed" | "expired";
export function voucherStatus(expiresAt: number, redeemedAt: number | null, now: number): VoucherStatus {
  if (redeemedAt !== null) return "redeemed";
  return now >= expiresAt ? "expired" : "valid";
}
