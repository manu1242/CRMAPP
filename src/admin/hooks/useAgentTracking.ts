import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  getAgentLeadTracking,
  assignAgentLead,
} from '../services/AgentTrackingService';
import { AgentTrackingFilters, AssignAgentLeadPayload } from '../models/AgentTrackingTypes';

export const AGENT_TRACKING_QUERY_KEY = 'agent-lead-tracking';

export function useAgentLeadTracking(filters: AgentTrackingFilters) {
  return useQuery({
    queryKey: [AGENT_TRACKING_QUERY_KEY, filters],
    queryFn: () => getAgentLeadTracking(filters),
    placeholderData: keepPreviousData, // keep the list while switching agent / stage / page
    staleTime: 1000 * 60,
  });
}

export function useAssignAgentLead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: AssignAgentLeadPayload) => assignAgentLead(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [AGENT_TRACKING_QUERY_KEY] });
    },
  });
}

