/**
 * Store-compliance switch for plan purchases inside the app.
 *
 * CRM plans are sold to companies / channel-partner organisations for their teams (business services), paid on the
 * web's own payment page (Razorpay / Cashfree, verified by the server). Apple App Review Guideline 3.1.3(c)
 * "Enterprise Services" allows such sales outside In-App Purchase; Google Play's Payments policy must be checked for
 * your listing. If a store review asks for it, build with EXPO_PUBLIC_ENABLE_PLAN_PURCHASES=false: every
 * "choose / pay / upgrade" button is hidden and the app shows plans, usage, transactions, refunds and cancellation
 * only — purchases then happen on the web.
 */
export const PLAN_PURCHASES_ENABLED = process.env.EXPO_PUBLIC_ENABLE_PLAN_PURCHASES !== 'false';
