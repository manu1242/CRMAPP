export type LeadErrorCode = 'invalid' | 'unavailable' | 'forbidden' | 'session' | 'offline' | 'server';

export interface LeadLoadError {
  code: LeadErrorCode;
  title: string;
  message: string;
  canRetry: boolean;
}

/** Turns a failed lead request into something the user can act on. */
export function describeLeadError(err: any): LeadLoadError {
  const status: number | undefined = err?.response?.status;
  if (status === 404) {
    // The server gives the same answer for "deleted" and "not yours", so neither is claimed here
    return {
      code: 'unavailable',
      title: 'Lead not available',
      message: 'This lead may have been deleted or assigned to someone else.',
      canRetry: false,
    };
  }
  if (status === 403) {
    return { code: 'forbidden', title: 'No access', message: "You don't have permission to view this lead.", canRetry: false };
  }
  if (status === 401) {
    return { code: 'session', title: 'Sign in again', message: 'Your session could not be renewed. Try again or sign in.', canRetry: true };
  }
  if (status) {
    return { code: 'server', title: "Couldn't load this lead", message: 'The server had a problem. Try again in a moment.', canRetry: true };
  }
  return { code: 'offline', title: "Couldn't load this lead", message: 'Check your internet connection and try again.', canRetry: true };
}

export const INVALID_LEAD: LeadLoadError = {
  code: 'invalid',
  title: 'Lead not available',
  message: "This link doesn't point to a lead.",
  canRetry: false,
};
