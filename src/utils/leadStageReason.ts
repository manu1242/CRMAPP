/** Web LeadStageCatalog.RequiresStageReason: these stages need a reason (stageReason). */
export const REASON_REQUIRED_STAGES = ['Junk', 'Dummy Lead', 'No Requirement'];

export function requiresStageReason(stage?: string | null): boolean {
  const key = String(stage ?? '').trim().toUpperCase();
  return REASON_REQUIRED_STAGES.some((s) => s.toUpperCase() === key);
}

/** Web LeadStageCatalog.DefaultStages (070d3a0) — used only until the API list loads. */
export const DEFAULT_LEAD_STAGES = [
  'New', 'Enquiry', 'Call Initiated', 'Call Not Picked', 'Contacted', 'Qualified',
  'Site Visit Requested', 'Site Visit Done', 'Office Meeting', 'Quotation', 'Quotation Sent',
  'Negotiation', 'Booked', 'Converted', 'Support', 'Junk', 'Dummy Lead', 'No Requirement',
];
