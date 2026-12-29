import { DEFAULT_LEAD_STAGES } from '../../utils/leadStageReason';
import { LeadItem } from './LeadTypes';

export interface SalesPipelineStageGroup {
  stage: string;
  label?: string;       // web column title
  count: number;        // after filters
  totalCount?: number;  // before filters
  leads: LeadItem[];
}

// Web LeadStageCatalog.DefaultStages (board columns before the API answers)
export const CANONICAL_PIPELINE_STAGES = DEFAULT_LEAD_STAGES;

// Web Sales Pipeline column titles (stage key stays the same)
// (070d3a0: columns show the stage name itself; "Contacted" is now its own stage)
const WEB_STAGE_LABELS: Record<string, string> = {
  'site visited': 'Site Visit Done',
  'site visit done': 'Site Visit Done',
};

export function getStageLabel(stage: string | null | undefined): string {
  if (!stage) return '';
  const lower = stage.trim().toLowerCase();
  return WEB_STAGE_LABELS[lower] ?? stage;
}

// Matches Web formatCardDate (Today, Yesterday, or DD MMM)
export function formatCardDate(dateStr?: string | null): string {
  if (!dateStr) return 'Today';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'Today';
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';

  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';

  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export interface UpdateLeadStagePayload {
  leadId: number;
  newStage: string;
  /** Required by the server for Junk / Dummy Lead / No Requirement */
  stageReason?: string;
}

export interface UpdateLeadStageResponseData {
  leadId: number;
  newStage: string;
}
