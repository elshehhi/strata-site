/**
 * The two field kits — structure, currency and prices. All display strings
 * live per-locale in lib/i18n.ts (`tiers` section).
 *
 * ── two plans, and the line between them is DNG ───────────────────
 * Basic and Pro. That is not a simplification imposed on the product; it is
 * what the product already did. `src/license.rs::tier_allows_pro` has always
 * been a two-valued gate, and Studio unlocked no extra FEATURE at all — only
 * more devices, which are already sold separately as a paid add-on
 * (server/supabase/functions/add-device). A third price that bought nothing
 * the add-on didn't was a third price too many.
 *
 * ── the ids are NOT the names ─────────────────────────────────────
 * `personal` and `professional` stay as ids on purpose. They are baked into
 * signed licence tokens (src/license.rs Claims::tier), into Stripe price and
 * product metadata, and into the Edge Functions' tier resolver
 * (server/supabase/functions/_shared/tier.ts). Renaming them would invalidate
 * every token for a cosmetic gain. The customer sees Basic and Pro; the
 * machinery keeps the names it was built with.
 *
 * ── prices ────────────────────────────────────────────────────────
 * Charged in dirhams. The amounts here are PRESENTATION — the charge comes
 * from the price ids in STRIPE_PRICES — so they must equal the live Stripe
 * prices. scripts/check-prices.mjs asserts that, and asserts that
 * server/activate.html (a separate, manually deployed page carrying its own
 * copy of this table) has not drifted from it.
 */
export type TierId = "personal" | "professional";

/** Everything is charged in dirhams. */
export const CURRENCY = "AED" as const;

/** A price as the reader should see it. Arabic gets the dirham sign it reads
    fastest; English gets the ISO code, which travels further than a symbol
    most keyboards cannot type. One helper, so a currency change is one edit
    rather than ten hard-coded `$` in five components — which is exactly how
    the old dollar prices came to be scattered. */
export function formatPrice(amount: number, lang: "ar" | "en" = "en"): string {
  return lang === "ar" ? `${amount} د.إ` : `${amount} AED`;
}

export interface Tier {
  id: TierId;
  /** Founding monthly price in AED — MUST equal the live Stripe price. */
  priceMonthly: number;
  /** Founding annual price in AED — MUST equal the live Stripe price. The
   *  yearly saving is derived, not asserted: both plans give exactly two
   *  months (33×12−330 = 66, 66×12−660 = 132). */
  priceAnnual: number;
  /** The regular monthly rate the founding price is discounted FROM — the
   *  struck-through anchor. Exactly double, so "50% off" is arithmetic rather
   *  than a claim. This becomes the real price on FOUNDING_DEADLINE. */
  regularMonthly: number;
  /** Machines one licence activates. More are a paid add-on. Must match
   *  server/supabase/functions/_shared/devices.ts. */
  devices: number;
  recommended?: boolean;
}

export const TIERS: Tier[] = [
  { id: "personal", priceMonthly: 33, priceAnnual: 330, regularMonthly: 66, devices: 1 },
  { id: "professional", priceMonthly: 66, priceAnnual: 660, regularMonthly: 132, devices: 2, recommended: true },
];

/** Yearly saving in whole dirhams vs. paying monthly for a year. */
export function annualSaving(t: Tier): number {
  return t.priceMonthly * 12 - t.priceAnnual;
}

/** Founding discount vs. the regular price, as a whole percentage. 50 for
    both, by construction. */
export function discountPct(t: Tier): number {
  return Math.round((1 - t.priceMonthly / t.regularMonthly) * 100);
}

export type Billing = "monthly" | "annual";

export function isBilling(x: string | null | undefined): x is Billing {
  return x === "monthly" || x === "annual";
}

/** Stripe trial days (0 = no trial). NEXT_PUBLIC so SSG pages and the
 *  checkout API read the same value; inlined at build time. Defaults to the
 *  14 that create-checkout actually grants, so the page cannot promise a
 *  different trial from the one Stripe gives. */
export const TRIAL_DAYS = Number(process.env.NEXT_PUBLIC_TRIAL_DAYS ?? 14) || 14;

/**
 * When the founding rate ends — a REAL deadline the countdown ticks to.
 *
 * The previous one (2026-07-13) passed unhonoured: the price never rose, so
 * for six weeks the site showed a permanent "50% off" against a dead date.
 * That is the failure mode to avoid, not the countdown itself.
 *
 * ⚠️ ON THIS DATE, both halves must happen in the same change:
 *   1. raise the live Stripe prices to `regularMonthly` (66 / 132 AED), and
 *   2. set priceMonthly = regularMonthly here (and the annual prices with it).
 * The countdown hides itself once the date passes, so forgetting step 1 is
 * silent — which is precisely how the last deadline slipped.
 *
 * ISO 8601 with an explicit offset (UAE, +04:00) so it means the same instant
 * for every visitor. Override per-env with NEXT_PUBLIC_FOUNDING_DEADLINE; set
 * empty to remove the countdown entirely.
 */
export const FOUNDING_DEADLINE =
  process.env.NEXT_PUBLIC_FOUNDING_DEADLINE?.trim() ?? "2026-09-25T23:59:59+04:00";

export function getTier(id: string | null | undefined): Tier | undefined {
  return TIERS.find((t) => t.id === id);
}

/**
 * The hosted activation page. The website never charges directly — a desktop
 * license must be bound to a Supabase account, so every "buy" routes here
 * (sign in → pay → the app unlocks). The chosen tier/billing rides along so
 * the activation page can pre-select it.
 */
export const ACTIVATE_URL =
  process.env.NEXT_PUBLIC_ACTIVATE_URL?.trim() || "https://activate.aelshehhi.com";

export function activateUrl(tier: TierId, billing: Billing = "monthly"): string {
  const p = new URLSearchParams({ tier, billing });
  return `${ACTIVATE_URL}/?${p.toString()}`;
}
