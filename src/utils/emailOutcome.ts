/** `emailSent` is set by the server only when its mail server accepted the customer's email. */
interface SavedResponse {
  message?: string;
  data?: { emailSent?: boolean } | any;
}

/**
 * Toast for a save that also emails the customer. The record is saved either way; the text says whether the
 * email went out, and never claims it did when the server didn't confirm it.
 */
export function savedToast(res: SavedResponse | null | undefined, saved: string) {
  const emailFailed = res?.data?.emailSent === false;
  return {
    type: emailFailed ? 'info' : 'success',
    text1: saved,
    text2: res?.message || (emailFailed ? 'The email to the customer was not sent.' : undefined),
    visibilityTime: emailFailed ? 6000 : 4000,
  };
}
