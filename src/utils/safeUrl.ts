import { getPlatformApiUrl } from '../api/remoteConfig';

/**
 * True when `url` is an http(s) link to our own backend — the platform domain (e.g. uproptech.com) or one
 * of its company subdomains (e.g. acme.uproptech.com). In dev against a LAN IP, that exact host is allowed.
 *
 * Use before Linking.openURL on any URL that came from the server (notification links, document paths),
 * so a bad or tampered value can't send users to a phishing page or open a local file:// / app scheme.
 */
export function isTrustedAppUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const target = new URL(url);
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return false;

    const platform = new URL(getPlatformApiUrl());
    const host = target.hostname.toLowerCase();
    const root = platform.hostname.toLowerCase();

    // Plain http only where the platform itself is http (local development)
    if (target.protocol === 'http:' && platform.protocol !== 'http:') return false;

    return host === root || host.endsWith(`.${root}`);
  } catch {
    return false;
  }
}
