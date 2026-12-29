import React, { useState } from 'react';
import { displayName, hasFullName } from '../../../utils/displayName';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import Toast from 'react-native-toast-message';
import { ArrowLeft, Clock, Download, FileText, Mail, Phone, Plus, ShieldCheck, Trash2, Upload, UserCircle2 } from 'lucide-react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { EmployeeDetailsService, EmployeeDocument } from '../../../admin/services/employeeDetailsService';
import { BottomSheet, SheetButtons } from '../../../admin/reports/components/ReportKit';

const MAX_FILE_BYTES = 15 * 1024 * 1024; // web: "Documents must be 15 MB or smaller."

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const d = new Date(value);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function InfoRow({ t, icon: Icon, label, value }: { t: ReturnType<typeof getAdminTheme>; icon: any; label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Icon size={16} color={t.textMuted} />
      <Text style={{ fontSize: 13, color: t.textSecondary, width: 110 }}>{label}</Text>
      <Text style={{ fontSize: 13.5, fontWeight: '700', color: t.textPrimary, flex: 1 }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** Web: /employeedetails/{id} — basic information, account timeline, employee account and documents. */
export default function EmployeeDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ userId?: string }>();
  const userId = Number(params.userId) || 0;
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['employeeDetails', userId],
    queryFn: () => EmployeeDetailsService.get(userId),
    select: (res) => res.data,
    enabled: userId > 0,
  });
  const employee = query.data;

  const [sheetOpen, setSheetOpen] = useState(false);
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState('General');
  const [file, setFile] = useState<{ uri: string; name: string; type: string; size: number } | null>(null);
  const [uploading, setUploading] = useState(false);

  const resetForm = () => {
    setDocName('');
    setDocType('General');
    setFile(null);
  };

  const pickFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      // web accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"
      type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'image/jpeg', 'image/png'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    if ((asset.size ?? 0) > MAX_FILE_BYTES) {
      Toast.show({ type: 'error', text1: 'Documents must be 15 MB or smaller.' });
      return;
    }
    setFile({ uri: asset.uri, name: asset.name, type: asset.mimeType || 'application/octet-stream', size: asset.size ?? 0 });
    if (!docName) setDocName(asset.name.replace(/\.[^.]+$/, ''));
  };

  const upload = async () => {
    if (!file) {
      Toast.show({ type: 'error', text1: 'Choose a document to upload.' });
      return;
    }
    setUploading(true);
    try {
      await EmployeeDetailsService.uploadDocument(userId, file, docName.trim() || file.name, docType);
      Toast.show({ type: 'success', text1: 'Document uploaded' });
      setSheetOpen(false);
      queryClient.invalidateQueries({ queryKey: ['employeeDetails', userId] });
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Upload failed', text2: err?.response?.data?.message || err?.message });
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = (doc: EmployeeDocument) =>
    Alert.alert('Delete document?', `"${doc.documentName}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await EmployeeDetailsService.deleteDocument(userId, doc.documentId);
            Toast.show({ type: 'success', text1: 'Document deleted' });
            queryClient.invalidateQueries({ queryKey: ['employeeDetails', userId] });
          } catch (err: any) {
            Toast.show({ type: 'error', text1: 'Delete failed', text2: err?.response?.data?.message || err?.message });
          }
        },
      },
    ]);

  const card = [styles.card, { backgroundColor: t.cardBg, borderColor: t.border }];

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <View style={styles.bar}>
        <TouchableOpacity onPress={() => router.back()} style={[styles.iconBtn, { backgroundColor: t.cardBg }]} accessibilityLabel="Back">
          <ArrowLeft size={19} color={t.textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: t.textPrimary }]} numberOfLines={1}>
          {employee ? displayName(employee.fullName, employee.username) : 'Employee'}
        </Text>
      </View>

      {query.isLoading ? (
        <ActivityIndicator color={t.brand} style={{ marginTop: 60 }} />
      ) : query.isError || !employee ? (
        <View style={styles.state}>
          <Text style={[styles.stateTitle, { color: t.textPrimary }]}>Couldn’t load this employee</Text>
          <TouchableOpacity onPress={() => query.refetch()} style={[styles.primary, { backgroundColor: t.brand }]}>
            <Text style={styles.primaryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: bottomSpacing + 24 }}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} colors={[t.brand]} tintColor={t.brand} />}
        >
          {/* Header */}
          <View style={[...card, { alignItems: 'center', gap: 8 }]}>
            <View style={[styles.avatar, { backgroundColor: t.badgeBg }]}>
              <Text style={{ fontSize: 22, fontWeight: '800', color: t.brand }}>{(displayName(employee.fullName, employee.username)[0] ?? '?').toUpperCase()}</Text>
            </View>
            <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>{displayName(employee.fullName, employee.username)}</Text>
            {hasFullName(employee.fullName) ? <Text style={{ fontSize: 13, color: t.textSecondary }}>{employee.username}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={[styles.badge, { backgroundColor: '#6366f11f' }]}>
                <Text style={[styles.badgeText, { color: '#6366f1' }]}>{employee.role}</Text>
              </View>
              <View style={[styles.badge, { backgroundColor: employee.isActive ? '#10b9811f' : '#ef44441f' }]}>
                <Text style={[styles.badgeText, { color: employee.isActive ? '#10b981' : '#ef4444' }]}>{employee.isActive ? 'Active' : 'Inactive'}</Text>
              </View>
            </View>
          </View>

          <View style={card}>
            <Text style={[styles.section, { color: t.textPrimary }]}>Basic information</Text>
            <InfoRow t={t} icon={Mail} label="Email" value={employee.email || '—'} />
            <InfoRow t={t} icon={Phone} label="Phone" value={employee.phone || '—'} />
          </View>

          <View style={card}>
            <Text style={[styles.section, { color: t.textPrimary }]}>Account</Text>
            <InfoRow t={t} icon={UserCircle2} label="Assigned role" value={employee.role} />
            <InfoRow t={t} icon={ShieldCheck} label="Access" value={employee.isActive ? 'Active' : 'Inactive'} />
            <InfoRow t={t} icon={Clock} label="Member since" value={formatDate(employee.createdDate)} />
            <InfoRow t={t} icon={Clock} label="Last activity" value={formatDate(employee.lastActivity)} />
          </View>

          <View style={card}>
            <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 4 }]}>
              <Text style={[styles.section, { color: t.textPrimary, marginBottom: 0 }]}>{`Documents · ${employee.documents.length}`}</Text>
              {employee.canManageDocuments ? (
                <TouchableOpacity
                  onPress={() => {
                    resetForm();
                    setSheetOpen(true);
                  }}
                  style={[styles.small, { backgroundColor: t.badgeBg }]}
                >
                  <Plus size={14} color={t.brand} />
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: t.brand }}>Add document</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {employee.documents.length === 0 ? (
              <Text style={{ fontSize: 13, color: t.textSecondary, paddingVertical: 12 }}>No documents uploaded for this employee yet.</Text>
            ) : (
              employee.documents.map((doc) => (
                <View key={`${doc.isLegacyAgentDocument ? 'a' : 'e'}${doc.documentId}`} style={[styles.doc, { borderTopColor: t.border }]}>
                  <View style={[styles.docIcon, { backgroundColor: t.inputBg }]}>
                    <FileText size={17} color={t.textSecondary} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }} numberOfLines={1}>
                      {doc.documentName}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: t.textSecondary, marginTop: 2 }} numberOfLines={1}>
                      {`${doc.documentType} · ${formatSize(doc.fileSize)} · ${formatDate(doc.uploadedOn)}`}
                    </Text>
                  </View>
                  {employee.canManageDocuments ? (
                    <>
                      <TouchableOpacity onPress={() => EmployeeDetailsService.downloadDocument(userId, doc)} hitSlop={8} accessibilityLabel={`Download ${doc.documentName}`}>
                        <Download size={18} color={t.brand} />
                      </TouchableOpacity>
                      {!doc.isLegacyAgentDocument ? (
                        <TouchableOpacity onPress={() => confirmDelete(doc)} hitSlop={8} accessibilityLabel={`Delete ${doc.documentName}`}>
                          <Trash2 size={18} color="#ef4444" />
                        </TouchableOpacity>
                      ) : null}
                    </>
                  ) : null}
                </View>
              ))
            )}
          </View>
        </ScrollView>
      )}

      {employee ? (
        <BottomSheet
          visible={sheetOpen}
          title="Add document"
          onClose={() => setSheetOpen(false)}
          footer={<SheetButtons onApply={upload} applyLabel="Upload" busy={uploading} />}
        >
          <Text style={[styles.label, { color: t.textPrimary }]}>File</Text>
          <TouchableOpacity onPress={pickFile} style={[styles.picker, { borderColor: t.border, backgroundColor: t.inputBg }]}>
            <Upload size={18} color={t.brand} />
            <Text style={{ flex: 1, fontSize: 14, color: file ? t.textPrimary : t.textMuted }} numberOfLines={1}>
              {file ? `${file.name} · ${formatSize(file.size)}` : 'Choose PDF, Word, text or image (max 15 MB)'}
            </Text>
          </TouchableOpacity>
          <Text style={[styles.label, { color: t.textPrimary }]}>Name</Text>
          <TextInput
            value={docName}
            onChangeText={setDocName}
            placeholder="e.g. Aadhaar card"
            placeholderTextColor={t.textMuted}
            style={[styles.input, { color: t.textPrimary, backgroundColor: t.inputBg }]}
          />
          <Text style={[styles.label, { color: t.textPrimary }]}>Type</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            {employee.documentTypes.map((type) => {
              const on = docType === type;
              return (
                <TouchableOpacity key={type} onPress={() => setDocType(type)} style={[styles.pill, { backgroundColor: on ? t.textPrimary : t.inputBg }]}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: on ? t.primaryBg : t.textSecondary }}>{type}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  iconBtn: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 20, fontWeight: '800' },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  section: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  avatar: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11.5, fontWeight: '800' },
  small: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 12 },
  doc: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
  docIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  state: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  stateTitle: { fontSize: 16, fontWeight: '800' },
  primary: { height: 44, paddingHorizontal: 22, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontWeight: '800' },
  label: { fontSize: 12.5, fontWeight: '800', marginTop: 16, marginBottom: 8 },
  picker: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', paddingHorizontal: 14 },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 14, fontSize: 14 },
  pill: { height: 34, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
