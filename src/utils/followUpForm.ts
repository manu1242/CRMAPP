/** Web "Add / Update Follow-Up" form (Views/Shared/_FollowUpModal.cshtml): same choices in the same order. */
export const FOLLOW_UP_STAGES = [
  'New', 'Office Meeting', 'Site Visit Requested', 'Site Visit Done', 'Quotation', 'Quotation Sent', 'Negotiation', 'Booked',
];
export const FOLLOW_UP_STATUSES = ['Active', 'Spoke', 'No Response', 'Lost'];
export const FOLLOW_UP_RATINGS = ['Cold', 'Warm', 'Hot', 'None'];

/** Only the app edits a saved follow-up, and it can also be finished there. */
const CLOSING_STATUSES = ['Completed', 'Cancelled'];

/** The choices, plus the saved value when it is an older one that is no longer offered. */
const withSaved = (choices: string[], saved?: string | null) =>
  (saved && !choices.includes(saved) ? [saved, ...choices] : choices).map((value) => ({ value, label: value }));

export const followUpStageOptions = (saved?: string | null) => withSaved(FOLLOW_UP_STAGES, saved);
export const followUpStatusOptions = (editing: boolean, saved?: string | null) =>
  withSaved(editing ? [...FOLLOW_UP_STATUSES, ...CLOSING_STATUSES] : FOLLOW_UP_STATUSES, saved);
export const followUpRatingOptions = (saved?: string | null) => withSaved(FOLLOW_UP_RATINGS, saved);

export interface FollowUpErrors {
  stage?: string;
  status?: string;
  date?: string;
  time?: string;
}

/** Same required fields and messages as the web form. */
export function followUpErrors(form: { stage: string; status: string; date: string; time: string }, noDateNeeded = false): FollowUpErrors {
  const errors: FollowUpErrors = {};
  if (!form.stage.trim()) errors.stage = 'Please select a stage';
  if (!form.status.trim()) errors.status = 'Please select a status';
  if (!noDateNeeded && !form.date) errors.date = 'Please select a follow-up date';
  if (!noDateNeeded && !form.time) errors.time = 'Please select a follow-up time';
  return errors;
}
