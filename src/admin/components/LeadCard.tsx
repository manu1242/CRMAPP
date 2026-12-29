import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Phone,
  Mail,
  MessageCircle,
  CalendarCheck,
  UserCheck,
  ChevronRight,
  MapPin,
  UserPlus,
  Star,
  ChevronDown,
  Check,
  Handshake,
  BadgeCheck,
  Pencil,
  Copy,
  Eye,
} from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';
import { LeadItem } from '../models/LeadTypes';
import LeadStatusBadge from './LeadStatusBadge';
import LeadAssignmentModal from './LeadAssignmentModal';
import LeadStageModal from './LeadStageModal';
import type { LeadPageMeta } from '../services/LeadActionsService';
import { usePermissionStore } from '../../authorization/store/permissionStore';

interface LeadCardProps {
  lead: LeadItem;
  canAssign?: boolean;
  canEditStage?: boolean;
  onAssignmentChange?: (leadId: number, agentId: number | null, agentName: string) => void;
  onStageChange?: (leadId: number, newStage: string) => void;
  /** Web Leads page permission flags (Source column, registration, handover) */
  meta?: LeadPageMeta | null;
  /** Selection mode (bulk export / delete) */
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (lead: LeadItem) => void;
  onLongPress?: (lead: LeadItem) => void;
  /** Call pressed — the screen logs the call and asks for the outcome (web RecordLeadCall / SaveCallOutcome) */
  onCall?: (lead: LeadItem) => void;
  onEditRegistration?: (lead: LeadItem) => void;
  onReadyToBook?: (lead: LeadItem) => void;
  onAssignHandover?: (lead: LeadItem) => void;
  /** Web: tapping the interested project / source adds it as a filter pill on the Leads list */
  onProjectPress?: (project: string) => void;
  onSourcePress?: (source: string) => void;
}

const AVATAR_PALETTES = [
  { bg: 'rgba(99, 102, 241, 0.12)', text: '#6366f1' }, // Indigo
  { bg: 'rgba(14, 165, 233, 0.12)', text: '#0284c7' }, // Sky
  { bg: 'rgba(16, 185, 129, 0.12)', text: '#059669' }, // Emerald
  { bg: 'rgba(245, 158, 11, 0.12)', text: '#d97706' }, // Amber
  { bg: 'rgba(168, 85, 247, 0.12)', text: '#9333ea' }, // Purple
  { bg: 'rgba(244, 63, 94, 0.12)', text: '#e11d48' },  // Rose
  { bg: 'rgba(20, 184, 166, 0.12)', text: '#0d9488' }, // Teal
];

function getAvatarPalette(id: number | string) {
  const num = typeof id === 'number' ? id : (id ? String(id).charCodeAt(0) : 0);
  return AVATAR_PALETTES[Math.abs(num) % AVATAR_PALETTES.length];
}

// Same format as web Leads list (formatDateNice): "DD Mon YYYY", '-' when empty
function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '-';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch {
    return '-';
  }
}

export default function LeadCard({
  lead,
  canAssign = true,
  canEditStage = true,
  onAssignmentChange,
  onStageChange,
  meta,
  selectable = false,
  selected = false,
  onToggleSelect,
  onLongPress,
  onCall,
  onEditRegistration,
  onReadyToBook,
  onAssignHandover,
  onProjectPress,
  onSourcePress,
}: LeadCardProps) {
  const router = useRouter();
  const canSeeAgentTracking = usePermissionStore((st) => st.canSeeRoute('/admin/teammanagement/AgentLeadTracking'));
  const { isDark } = useTheme();
  const adminTheme = getAdminTheme(isDark);

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [currentStage, setCurrentStage] = useState(lead.stage || 'New');
  const [assignedAgentName, setAssignedAgentName] = useState(
    lead.assignedToAgentName ||
    (lead as any).assignedAgentName ||
    (lead as any).executiveName ||
    (lead.assignedToAgentId ? 'Assigned' : 'Unassigned')
  );

  React.useEffect(() => {
    const nextName =
      lead.assignedToAgentName ||
      (lead as any).assignedAgentName ||
      (lead as any).executiveName;
    if (nextName) {
      setAssignedAgentName(nextName);
    }
  }, [lead.assignedToAgentName, (lead as any).assignedAgentName, (lead as any).executiveName]);

  const isAssigned = !!(lead.assignedToAgentId || (assignedAgentName && assignedAgentName !== 'Unassigned'));
  const canOpenAgent = canSeeAgentTracking && !!lead.assignedToAgentId;

  const cardBg = adminTheme.cardBg;
  const textColor = adminTheme.textPrimary;
  const subTextColor = adminTheme.textSecondary;
  const borderCol = adminTheme.border;

  const leadName = lead.fullName || lead.name || 'Unnamed Lead';
  const initial = (leadName.trim() || 'L').charAt(0).toUpperCase();
  const avatarStyle = getAvatarPalette(lead.leadId || leadName);

  // Same values/fallbacks as web Leads list columns
  const formattedDate = formatDate(lead.createdDate || lead.createdOn);
  const formattedFollowUp = formatDate(lead.followUpDate);
  const sourceText = lead.source || 'Website';
  const locationText = lead.preferredLocation || lead.groupName || 'Direct / General';

  const cleanPhone = (lead.phone || '').replace(/[^0-9+]/g, '');

  const handleCall = (e: any) => {
    e?.stopPropagation();
    if (!cleanPhone) return;
    if (onCall) onCall(lead);
    else Linking.openURL(`tel:${cleanPhone}`);
  };

  // Web parity: Source column only with the "View source" permission
  const showSource = meta ? meta.canViewSource : true;
  // Partner handover (web: partner team → "Mark Ready to Book"; Admin → "Assign to Agent" on Ready-to-Book leads)
  const handover = lead.handoverStatus || 'Partner';
  const handoverLocked = !!meta?.isPartnerTeam && (handover === 'ReadyToBook' || handover === 'HandedOver');
  // A colleague's lead (web "View all"): shown, but nothing on it can be changed
  const canManage = lead.canManageLead !== false;
  const duplicateCount = lead.duplicateGroupSize ?? 0;
  const canReadyToBook = canManage && !!meta?.isPartnerTeam && handover === 'Partner' && !!onReadyToBook && !!meta?.canEdit;
  const canAssignHandover = !!meta?.isAdmin && handover === 'ReadyToBook' && !!onAssignHandover;
  // Only the Leads list API returns the registration status (screens that pass `meta`)
  const showRegistration = !!meta;
  const registration = lead.leadRegistrationStatus || 'Not Registered';
  // Grid of 2 columns: the follow-up cell spans the row when it would be alone
  // Cells before follow-up: project, location, assigned, created (+ source, registration)
  const followUpFull = (4 + (showSource ? 1 : 0) + (showRegistration ? 1 : 0)) % 2 === 0;
  const canEditRegistration = canManage && !!meta?.canEditRegistration && !handoverLocked && !!onEditRegistration;
  const registrationTint =
    registration === 'Registered' ? '#059669' : registration === 'Not Registered' || registration === 'Not supported' ? '#64748b' : '#d97706';

  const handleWhatsApp = (e: any) => {
    e?.stopPropagation();
    if (cleanPhone) {
      const num = cleanPhone.startsWith('+') ? cleanPhone.replace('+', '') : `91${cleanPhone}`;
      Linking.openURL(`whatsapp://send?phone=${num}&text=Hello%20${encodeURIComponent(leadName)}`);
    }
  };

  const handleEmail = (e: any) => {
    e?.stopPropagation();
    if (lead.email) Linking.openURL(`mailto:${lead.email}`);
  };

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => (selectable && onToggleSelect ? onToggleSelect(lead) : router.push(`/admin/leads/${lead.leadId}`))}
        onLongPress={onLongPress ? () => onLongPress(lead) : undefined}
        delayLongPress={350}
        accessibilityState={selectable ? { selected } : undefined}
        style={[
          styles.card,
          {
            backgroundColor: cardBg,
            borderColor: selected ? adminTheme.brand : borderCol,
          },
          selected && { borderWidth: 1.5 },
        ]}
      >
        {/* Top Header: Avatar + Info + Badges */}
        <View style={styles.headerRow}>
          <View style={styles.profileSection}>
            {selectable ? (
              <View
                style={[
                  styles.selectBox,
                  { borderColor: selected ? adminTheme.brand : borderCol, backgroundColor: selected ? adminTheme.brand : 'transparent' },
                ]}
              >
                {selected ? <Check size={14} color="#ffffff" /> : null}
              </View>
            ) : (
              <View style={[styles.avatar, { backgroundColor: avatarStyle.bg }]}>
                <Text style={[styles.avatarText, { color: avatarStyle.text }]}>{initial}</Text>
              </View>
            )}
            <View style={styles.nameMeta}>
              <Text style={[styles.leadName, { color: textColor }]} numberOfLines={1}>
                {leadName}
              </Text>
              <View style={styles.metaSubRow}>
                <Text style={[styles.metaSubText, { color: subTextColor }]}>
                  {lead.phone || '-'}
                </Text>
                {lead.rating ? (
                  <View style={styles.ratingChip}>
                    <Star size={11} color="#f59e0b" fill="#f59e0b" />
                    <Text style={styles.ratingText}>{lead.rating}</Text>
                  </View>
                ) : null}
                {duplicateCount > 1 ? (
                  <View style={styles.flagChip} accessibilityLabel={`${duplicateCount} leads share this phone number`}>
                    <Copy size={10} color="#d97706" />
                    <Text style={[styles.flagText, { color: '#d97706' }]}>{duplicateCount} with this number</Text>
                  </View>
                ) : null}
                {!canManage ? (
                  <View style={styles.flagChip}>
                    <Eye size={10} color={subTextColor} />
                    <Text style={[styles.flagText, { color: subTextColor }]}>View only</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          {/* Badges on Right */}
          <View style={styles.badgeColumn}>
            {canEditStage ? (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={(e) => {
                  e.stopPropagation();
                  setStageModalOpen(true);
                }}
                style={styles.stageButton}
              >
                <LeadStatusBadge value={currentStage || 'New'} type="stage" size="sm" />
                <ChevronDown size={12} color={subTextColor} style={{ marginLeft: 2 }} />
              </TouchableOpacity>
            ) : (
              <LeadStatusBadge value={currentStage || 'New'} type="stage" size="sm" />
            )}

          </View>
        </View>

        {/* Contact Strip with Quick Communication Actions (No border boxes) */}
        <View style={styles.contactRow}>
          <View style={styles.contactInfoCol}>
            {lead.email ? (
              <Text style={[styles.contactEmail, { color: subTextColor }]} numberOfLines={1}>
                {lead.email}
              </Text>
            ) : null}
          </View>

          <View style={styles.actionButtons}>
            {cleanPhone ? (
              <TouchableOpacity
                onPress={handleCall}
                style={[styles.iconButton]}
                accessibilityLabel="Call Lead"
              >
                <Phone size={14} color="#0284c7" />
              </TouchableOpacity>
            ) : null}

            {cleanPhone ? (
              <TouchableOpacity
                onPress={handleWhatsApp}
                style={[styles.iconButton]}
                accessibilityLabel="WhatsApp Lead"
              >
                <MessageCircle size={14} color="#16a34a" />
              </TouchableOpacity>
            ) : null}

            {lead.email ? (
              <TouchableOpacity
                onPress={handleEmail}
                style={[styles.iconButton]}
                accessibilityLabel="Email Lead"
              >
                <Mail size={14} color="#6366f1" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Labeled fields — same titles/values as web Leads list */}
        <View style={styles.infoGrid}>
          <View style={styles.infoCell}>
            <Text style={[styles.infoLabel, { color: subTextColor }]}>INTERESTED PROJECT</Text>
            {lead.interestedProject ? (
              <TouchableOpacity
                disabled={!onProjectPress || selectable}
                onPress={(e) => {
                  e.stopPropagation();
                  onProjectPress?.(lead.interestedProjectFilter || lead.interestedProject!);
                }}
                accessibilityLabel={`Filter leads by project ${lead.interestedProject}`}
                hitSlop={6}
              >
                <Text style={[styles.infoValue, styles.filterLink]} numberOfLines={1}>{lead.interestedProject}</Text>
                {lead.interestedProjectLocation ? (
                  <Text style={[styles.infoSub, { color: subTextColor }]} numberOfLines={1}>{lead.interestedProjectLocation}</Text>
                ) : null}
              </TouchableOpacity>
            ) : (
              <Text style={[styles.infoValue, { color: subTextColor }]}>-</Text>
            )}
          </View>
          {showSource ? (
            <View style={styles.infoCell}>
              <Text style={[styles.infoLabel, { color: subTextColor }]}>SOURCE</Text>
              {lead.source && onSourcePress && !selectable ? (
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation();
                    onSourcePress(lead.source);
                  }}
                  accessibilityLabel={`Filter leads by source ${sourceText}`}
                  hitSlop={6}
                >
                  <Text style={[styles.infoValue, styles.filterLink]} numberOfLines={1}>{sourceText}</Text>
                </TouchableOpacity>
              ) : (
                <Text style={[styles.infoValue, { color: textColor }]} numberOfLines={1}>{sourceText}</Text>
              )}
            </View>
          ) : null}
          <View style={styles.infoCell}>
            <Text style={[styles.infoLabel, { color: subTextColor }]}>LOCATION</Text>
            <View style={styles.infoValueRow}>
              <MapPin size={11} color="#8b5cf6" />
              <Text style={[styles.infoValue, { color: textColor }]} numberOfLines={1}>{locationText}</Text>
            </View>
          </View>
          <View style={styles.infoCell}>
            <Text style={[styles.infoLabel, { color: subTextColor }]}>ASSIGNED TO</Text>
            {isAssigned ? (
              <View style={styles.agentRow}>
                {/* Web: the agent's name links to Agent Lead Tracking for that agent; the pencil reassigns */}
                <TouchableOpacity
                  disabled={!canOpenAgent || selectable}
                  onPress={(e) => {
                    e.stopPropagation();
                    router.push(`/admin/teammanagement/AgentLeadTracking?executiveId=${lead.assignedToAgentId}` as any);
                  }}
                  style={[styles.agentButton, { flexShrink: 1 }]}
                  accessibilityLabel={`Open ${assignedAgentName}`}
                >
                  <UserCheck size={12} color="#059669" />
                  <Text style={[styles.agentText, canOpenAgent && styles.agentLink]} numberOfLines={1}>
                    {assignedAgentName}
                  </Text>
                </TouchableOpacity>
                {canAssign ? (
                  <TouchableOpacity
                    onPress={(e) => {
                      e.stopPropagation();
                      setAssignModalOpen(true);
                    }}
                    hitSlop={8}
                    accessibilityLabel="Change assigned agent"
                    style={styles.agentEdit}
                  >
                    <Pencil size={11} color="#059669" />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <TouchableOpacity
                disabled={!canAssign}
                onPress={(e) => {
                  e.stopPropagation();
                  setAssignModalOpen(true);
                }}
                style={styles.unassignedButton}
              >
                <UserPlus size={12} color="#d97706" />
                <Text style={styles.unassignedText}>Unassigned</Text>
                {canAssign ? <ChevronDown size={11} color="#d97706" /> : null}
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.infoCell}>
            <Text style={[styles.infoLabel, { color: subTextColor }]}>CREATED</Text>
            <Text style={[styles.infoValue, { color: textColor }]} numberOfLines={1}>{formattedDate}</Text>
          </View>
          {showRegistration ? (
          <View style={styles.infoCell}>
            <Text style={[styles.infoLabel, { color: subTextColor }]}>REGISTRATION</Text>
            <TouchableOpacity
              disabled={!canEditRegistration}
              onPress={(e) => {
                e.stopPropagation();
                onEditRegistration?.(lead);
              }}
              style={styles.infoValueRow}
              accessibilityLabel={`Lead registration: ${registration}`}
            >
              <BadgeCheck size={11} color={registrationTint} />
              <Text style={[styles.infoValue, { color: registrationTint, flexShrink: 1 }]} numberOfLines={1}>
                {registration}
              </Text>
              {canEditRegistration ? <ChevronDown size={11} color={registrationTint} /> : null}
            </TouchableOpacity>
          </View>
          ) : null}
          <View style={[styles.infoCell, followUpFull && styles.infoCellFull]}>
            <Text style={[styles.infoLabel, { color: subTextColor }]}>NEXT FOLLOW-UP</Text>
            <View style={styles.infoValueRow}>
              {lead.followUpDate ? <CalendarCheck size={11} color="#d97706" /> : null}
              <Text style={[styles.infoValue, { color: textColor }]} numberOfLines={1}>{formattedFollowUp}</Text>
              <View style={{ flex: 1 }} />
              <ChevronRight size={14} color={subTextColor} />
            </View>
          </View>
        </View>

        {/* Partner handover (web Leads page actions) */}
        {handover === 'ReadyToBook' || handover === 'HandedOver' || canReadyToBook ? (
          <View style={[styles.handoverRow, { borderTopColor: borderCol }]}>
            {handover === 'ReadyToBook' || handover === 'HandedOver' ? (
              <View style={styles.infoValueRow}>
                <Handshake size={12} color="#7c3aed" />
                <Text style={[styles.infoValue, { color: '#7c3aed' }]}>
                  {handover === 'ReadyToBook' ? 'Ready to book · with Admin' : 'Handed over'}
                </Text>
              </View>
            ) : (
              <View />
            )}
            {canReadyToBook ? (
              <TouchableOpacity
                onPress={(e) => {
                  e.stopPropagation();
                  onReadyToBook?.(lead);
                }}
                style={[styles.handoverBtn, { borderColor: '#7c3aed' }]}
              >
                <Handshake size={12} color="#7c3aed" />
                <Text style={[styles.handoverBtnText, { color: '#7c3aed' }]}>Mark ready to book</Text>
              </TouchableOpacity>
            ) : canAssignHandover ? (
              <TouchableOpacity
                onPress={(e) => {
                  e.stopPropagation();
                  onAssignHandover?.(lead);
                }}
                style={[styles.handoverBtn, { borderColor: '#7c3aed' }]}
              >
                <UserPlus size={12} color="#7c3aed" />
                <Text style={[styles.handoverBtnText, { color: '#7c3aed' }]}>Assign to agent</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </TouchableOpacity>

      {/* Stage Editor Modal */}
      <LeadStageModal
        visible={stageModalOpen}
        onClose={() => setStageModalOpen(false)}
        leadId={lead.leadId}
        leadName={leadName}
        currentStage={currentStage}
        onSuccess={(newStage) => {
          setCurrentStage(newStage);
          if (onStageChange) {
            onStageChange(lead.leadId, newStage);
          }
        }}
      />

      {/* Assignment Modal */}
      <LeadAssignmentModal
        visible={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        leadId={lead.leadId}
        leadName={leadName}
        currentAgentId={lead.assignedToAgentId}
        currentAgentName={assignedAgentName}
        onSuccess={(newAgentId, newAgentName) => {
          setAssignedAgentName(newAgentName);
          if (onAssignmentChange) {
            onAssignmentChange(lead.leadId, newAgentId, newAgentName);
          }
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flagChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  flagText: { fontSize: 11, fontWeight: '600' },
  selectBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  handoverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    marginTop: 10,
    paddingTop: 10,
    gap: 8,
  },
  handoverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  handoverBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 15,
    marginBottom: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 5,
      },
      android: {
        elevation: 1.5,
      },
    }),
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '800',
  },
  nameMeta: {
    flex: 1,
  },
  leadName: {
    fontSize: 13,
    fontWeight: '400',
    letterSpacing: 0.1,
  },
  metaSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  metaSubText: {
    fontSize: 11.5,
    fontWeight: '300',
  },
  ratingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginLeft: 3,
  },
  ratingText: {
    fontSize: 10,
    fontWeight: '300',
    color: '#d97706',
  },
  badgeColumn: {
    alignItems: 'flex-end',
    gap: 4,
  },
  stageButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 8,
  },
  contactInfoCol: {
    flex: 1,
  },
  contactPhone: {
    fontSize: 13,
    fontWeight: '300',
    letterSpacing: 0.2,
  },
  contactEmail: {
    fontSize: 11.5,
    marginTop: 1,
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  tagItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 8,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '500',
  },
  followUpWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 9,
  },
  followUpText: {
    fontSize: 11.5,
    fontWeight: '500',
    flex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 11,
  },
  agentCol: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  agentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
    maxWidth: '90%',
  },
  agentText: {
    fontSize: 11.5,
    fontWeight: '300',
    color: '#059669',
  },
  unassignedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  unassignedText: {
    fontSize: 11.5,
    fontWeight: '300',
    color: '#d97706',
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 10,
    rowGap: 8,
  },
  infoCell: {
    width: '50%',
    paddingRight: 8,
  },
  infoCellFull: {
    width: '100%',
  },
  infoLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 12,
    fontWeight: '400',
    flexShrink: 1,
  },
  agentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  agentLink: {
    textDecorationLine: 'underline',
  },
  agentEdit: {
    padding: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(5, 150, 105, 0.12)',
  },
  /** Tappable value that adds a Leads filter pill (web project / source filter triggers) */
  filterLink: {
    color: '#2563eb',
    fontWeight: '600',
  },
  infoSub: {
    fontSize: 10.5,
    marginTop: 1,
  },
  infoValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateText: {
    fontSize: 11,
    fontWeight: '500',
  },
});
