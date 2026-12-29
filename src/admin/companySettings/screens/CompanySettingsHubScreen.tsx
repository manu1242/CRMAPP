import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, RefreshControl, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme, AdminThemeTokens } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { SETTINGS_GROUPS, SETTINGS_STRINGS, SettingsSection, visibleSections } from '../constants';
import { CompanySettings } from '../models/CompanySettingsTypes';
import { sectionIssueCount } from '../validation';
import { useCompanySettings } from '../hooks/useCompanySettings';
import { changedFields } from '../hooks/useSettingsSection';
import { useCompanySettingsDraftStore } from '../store/useCompanySettingsDraftStore';
import { settingsErrorMessage } from '../services/CompanySettingsService';
import { DANGER, SettingsError, SettingsLoading, SettingsTopBar } from '../components/SettingsUI';

/** One-line live summary of what is configured in each section. */
function summary(section: SettingsSection, data: CompanySettings): string {
  const v = data.values;
  const join = (...parts: (string | undefined)[]) => parts.filter((p) => !!p && p.trim()).join(' · ');
  switch (section.id) {
    case 'profile':
      return join(v.CompanyName, v.CompanyGST) || 'Not set up yet';
    case 'address':
      return join([v.CompanyCity, v.CompanyState].filter(Boolean).join(', '), v.CompanyPincode) || 'No address yet';
    case 'branding':
      return join(data.companyLogo ? 'Logo uploaded' : 'No logo', data.collapsedLogo ? 'Sidebar logo set' : 'Sidebar uses logo');
    case 'financial':
      return join(`GST ${v.GSTRate}%`, `Booking ${v.BookingPercentage}%`, `EMI ${v.EMIStructure}`);
    case 'attendance':
      return `${v.AttendanceRequiredHours || '—'} hours per working day`;
    case 'numbering':
      return join(v.InvoicePrefix, v.QuotationPrefix, v.BookingPrefix);
    case 'leadAssignment':
      return v.LeadAssignmentMode === 'automatic'
        ? `Automatic · ${v.LeadAssignmentStrategy === 'project' ? 'nearest project' : 'nearest agent'}`
        : 'Manual';
    case 'officeHours':
      return join(`${v.LeadOfficeHoursStartTime} – ${v.LeadOfficeHoursEndTime}`, `${(v.LeadOfficeWorkingDays || '').split(',').filter(Boolean).length} days`);
    case 'leadActivity':
      return join(
        `Reason after ${v.LeadInactivityThresholdValue} ${(v.LeadInactivityThresholdUnit || '').toLowerCase()}`,
        `notes editable ${v.LeadNoteEditWindowValue} ${(v.LeadNoteEditWindowUnit || '').toLowerCase()}`
      );
    case 'session':
      return join(`Idle ${v.BrowserIdleTimeoutMinutes} min`, `max ${v.BrowserMaximumSessionDays} days`);
    default:
      return '';
  }
}

function SectionRow({
  t,
  section,
  data,
  hasDraft,
  onPress,
  last,
}: {
  t: AdminThemeTokens;
  section: SettingsSection;
  data: CompanySettings;
  hasDraft: boolean;
  onPress: () => void;
  last: boolean;
}) {
  const issues = sectionIssueCount(section, data.values);
  const status = issues ? SETTINGS_STRINGS.needsAttention(issues) : hasDraft ? SETTINGS_STRINGS.draft : '';
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.6}
      style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}
      accessibilityRole="button"
      accessibilityLabel={`${section.title}. ${status || SETTINGS_STRINGS.complete}`}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: t.textPrimary }]}>{section.title}</Text>
        <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }} numberOfLines={1}>
          {summary(section, data)}
        </Text>
      </View>
      {status ? <Text style={{ fontSize: 12, fontWeight: '600', color: issues ? DANGER : t.textSecondary }}>{status}</Text> : null}
      <ChevronRight size={18} color={t.textMuted} />
    </TouchableOpacity>
  );
}

/** Web: Views/Settings/Index.cshtml — one long form on web, a list of focused screens on mobile. */
export function CompanySettingsHubScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const query = useCompanySettings();
  const draftFields = useCompanySettingsDraftStore((s) => s.fields);
  const draftLogos = useCompanySettingsDraftStore((s) => s.logos);
  const data = query.data;

  if (query.isLoading) return <SettingsLoading t={t} />;
  if (!data) return <SettingsError t={t} message={settingsErrorMessage(query.error)} onRetry={() => query.refetch()} />;

  const hasDraft = (section: SettingsSection) =>
    Object.keys(changedFields(section, data.values, draftFields)).length > 0 ||
    (section.id === 'branding' && (!!draftLogos.company || !!draftLogos.collapsed));

  const groups = SETTINGS_GROUPS.map((group) => ({
    group,
    sections: visibleSections(data).filter((section) => section.group === group),
  })).filter((g) => g.sections.length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <SettingsTopBar t={t} title={SETTINGS_STRINGS.hubTitle} subtitle={SETTINGS_STRINGS.hubSubtitle} />

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: bottomSpacing + 24 }}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} colors={[t.brand]} tintColor={t.brand} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.company}>
          {data.companyLogo ? (
            <Image source={{ uri: data.companyLogo }} style={[styles.logo, { borderColor: t.border }]} resizeMode="contain" />
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: t.textPrimary }} numberOfLines={1}>
              {data.values.CompanyName || 'Your company'}
            </Text>
            <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }} numberOfLines={1}>
              {[data.values.CompanyGST && `GSTIN ${data.values.CompanyGST}`, data.values.CompanyCity].filter(Boolean).join(' · ') ||
                'Add your company details to appear on invoices'}
            </Text>
          </View>
        </View>

        {!data.canEdit ? <Text style={{ fontSize: 13, color: t.textSecondary }}>{SETTINGS_STRINGS.readOnly}</Text> : null}

        {groups.map(({ group, sections }) => (
          <View key={group}>
            <Text style={[styles.groupLabel, { color: t.textMuted }]}>{group.toUpperCase()}</Text>
            <View style={[styles.groupCard, { backgroundColor: t.cardBg, borderColor: t.border }]}>
              {sections.map((section, index) => (
                <SectionRow
                  key={section.id}
                  t={t}
                  section={section}
                  data={data}
                  hasDraft={hasDraft(section)}
                  last={index === sections.length - 1}
                  onPress={() => router.push(section.route as any)}
                />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  company: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 48, height: 48, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth },
  groupLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6, marginLeft: 4 },
  groupCard: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
});
