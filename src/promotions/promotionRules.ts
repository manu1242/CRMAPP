import AsyncStorage from '@react-native-async-storage/async-storage';

/** Promotions the platform owner shows to company users (web _TenantAdvertisementPopup.cshtml, same rules). */
export interface PromotionSlide {
  id: number;
  imageUrl: string;
  actionType: 'Button' | 'Link' | 'Text' | 'Empty' | string;
  targetUrl?: string | null;
  buttonText?: string | null;
  promotionalText?: string | null;
}

export interface Promotion {
  id: number;
  name: string;
  /** Changes when the campaign is edited: its show count then starts again */
  updatedAtUtc: string;
  maxShowsPerUser: number;
  cooldownHours: number;
  slides: PromotionSlide[];
}

export interface PromotionFeed {
  serverNowUtc: string;
  campaigns: Promotion[];
}

export interface ShowState {
  viewCount: number;
  lastShownAt: number;
}

const HOUR_MS = 60 * 60 * 1000;

export function canShow(promotion: Promotion, state: ShowState, serverNow: number): boolean {
  if (!promotion.slides?.length) return false;
  if (state.viewCount >= promotion.maxShowsPerUser) return false;
  return !state.lastShownAt || serverNow - state.lastShownAt >= promotion.cooldownHours * HOUR_MS;
}

export const isHttpUrlOrPath = (url: string) => /^(https?:\/\/[^\s/]+|\/(?![/\\]))/i.test(url.trim());

/** Only web links open: http(s), or a path on the CRM's own site. Anything else → null (no link). */
export function safePromotionUrl(url: string | null | undefined, siteUrl: string): string | null {
  const value = (url ?? '').trim();
  if (!isHttpUrlOrPath(value)) return null;
  return value.startsWith('/') ? `${siteUrl.replace(/\/+$/, '')}${value}` : value;
}

const keyFor = (identity: string, p: Promotion) => `crm.promotions.${identity}.${p.id}.${p.updatedAtUtc}`;

export async function readShowState(identity: string, promotion: Promotion): Promise<ShowState> {
  const raw = await AsyncStorage.getItem(keyFor(identity, promotion));
  try {
    const state = raw ? JSON.parse(raw) : null;
    if (Number.isFinite(state?.viewCount) && Number.isFinite(state?.lastShownAt)) return state;
  } catch {
    // Damaged entry: count from zero
  }
  return { viewCount: 0, lastShownAt: 0 };
}

export const writeShowState = (identity: string, promotion: Promotion, state: ShowState) =>
  AsyncStorage.setItem(keyFor(identity, promotion), JSON.stringify(state));

/** Closing restarts the waiting time without counting another view. */
export async function markClosed(identity: string, promotion: Promotion, serverNow: number) {
  const state = await readShowState(identity, promotion);
  await writeShowState(identity, promotion, { ...state, lastShownAt: serverNow });
}

/** First campaign this user may see now. Throws when the phone's storage can't be read: then nothing is shown. */
export async function nextPromotion(identity: string, promotions: Promotion[], serverNow: number, dismissed: ReadonlySet<string>) {
  for (const promotion of promotions) {
    if (dismissed.has(`${identity}.${promotion.id}`)) continue;
    const state = await readShowState(identity, promotion);
    if (canShow(promotion, state, serverNow)) return { promotion, state };
  }
  return null;
}

/** The app's landing screens. A promotion never appears over a form or a record someone is working on. */
export function isPromotionScreen(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '').toLowerCase();
  return ['/admin/dashboard', '/admin/partnerdashboard', '/admin/leads', '/admin/reports', '/admin/reports/analytics'].includes(path);
}
