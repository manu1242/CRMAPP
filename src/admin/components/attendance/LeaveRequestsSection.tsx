import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Modal,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { Umbrella, ClipboardCheck, Plus, Check, X, CalendarX } from 'lucide-react-native';
import { AdminThemeTokens } from '../../../theme/adminTheme';
import {
  attendanceService,
  CalendarData,
  LeaveRequestItem,
  LeaveTypeOption,
} from '../../../Services/attendanceService';
import { DateFieldButton, DatePickerModal, toIsoDate } from '../../reports/components/DatePickerModal';

/** Web Calendar.cshtml leave-type dropdown (used if the server sends none). */
const DEFAULT_LEAVE_TYPES: LeaveTypeOption[] = [
  { value: 'Casual', label: 'Casual Leave' },
  { value: 'Sick', label: 'Sick Leave' },
  { value: 'Emergency', label: 'Emergency Leave' },
  { value: 'Vacation', label: 'Vacation Leave' },
  { value: 'WeeklyOff', label: 'Weekly Off' },
  { value: 'PublicHoliday', label: 'Public Holiday' },
];

const STATUS_COLORS: Record<string, string> = {
  Approved: '#10b981',
  Rejected: '#ef4444',
  Pending: '#f59e0b',
  Cancelled: '#64748b',
};

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

interface Props {
  t: AdminThemeTokens;
  data: CalendarData | null;
  /** Reload the calendar after a change (approved leave changes day statuses). */
  onChanged: () => void;
}

/**
 * Web Attendance/Calendar "Leave Requests" (agent: request + history) and
 * "Pending Leave Reviews" (Attendance Management: approve / reject).
 */
export default function LeaveRequestsSection({ t, data, onChanged }: Props) {
  const canRequest = !!data?.canRequestLeave;
  const canReview = !!data?.canReviewLeave;
  const history = data?.leaveRequests ?? [];
  const pending = data?.pendingLeaveRequests ?? [];
  const leaveTypes = data?.leaveTypes?.length ? data.leaveTypes : DEFAULT_LEAVE_TYPES;

  // Request form
  const [showForm, setShowForm] = useState(false);
  const [leaveType, setLeaveType] = useState(leaveTypes[0].value);
  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Review
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LeaveRequestItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const isWeeklyOff = leaveType === 'WeeklyOff';

  const openForm = () => {
    const today = toIsoDate(new Date());
    setLeaveType(leaveTypes[0].value);
    setFromDate(today);
    setToDate(today);
    setReason('');
    setShowForm(true);
  };

  const submitRequest = async () => {
    const trimmed = reason.trim();
    const effectiveTo = isWeeklyOff ? fromDate : toDate;
    if (!fromDate || !effectiveTo) {
      Toast.show({ type: 'error', text1: 'Select the From and To dates.' });
      return;
    }
    if (effectiveTo < fromDate) {
      Toast.show({ type: 'error', text1: 'The leave end date cannot be before the start date.' });
      return;
    }
    if (!trimmed) {
      Toast.show({ type: 'error', text1: 'Enter a leave reason.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await attendanceService.requestLeave({
        leaveType,
        fromDate,
        toDate: effectiveTo,
        reason: trimmed,
      });
      if (res.success) {
        Toast.show({
          type: 'success',
          text1: 'Leave requested',
          text2: res.message || 'Leave request sent to your administrator for review.',
        });
        setShowForm(false);
        onChanged();
      } else {
        Toast.show({ type: 'error', text1: 'Request failed', text2: res.message });
      }
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Request failed', text2: errorMessage(err, 'Unable to send the leave request.') });
    } finally {
      setSubmitting(false);
    }
  };

  const approve = async (req: LeaveRequestItem) => {
    setBusyId(req.leaveRequestId);
    try {
      const res = await attendanceService.approveLeave({ leaveRequestId: req.leaveRequestId });
      if (res.success) {
        Toast.show({ type: 'success', text1: res.message || 'Leave request approved.' });
        onChanged();
      } else {
        Toast.show({ type: 'error', text1: 'Approval failed', text2: res.message });
      }
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Approval failed', text2: errorMessage(err, 'Unable to approve the request.') });
    } finally {
      setBusyId(null);
    }
  };

  const cancelApproved = async (req: LeaveRequestItem) => {
    setBusyId(req.leaveRequestId);
    try {
      const res = await attendanceService.cancelLeave(req.leaveRequestId);
      if (res.success) {
        Toast.show({ type: 'success', text1: res.message || 'Leave cancelled.' });
        onChanged();
      } else {
        Toast.show({ type: 'error', text1: 'Leave not cancelled', text2: res.message });
      }
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Leave not cancelled', text2: errorMessage(err, 'Unable to cancel the leave.') });
    } finally {
      setBusyId(null);
    }
  };

  const confirmCancel = (req: LeaveRequestItem) =>
    Alert.alert(
      'Cancel this leave?',
      `${req.agentName}, ${req.formattedDates}. These dates go back to normal attendance.`,
      [
        { text: 'Keep leave', style: 'cancel' },
        { text: 'Cancel leave', style: 'destructive', onPress: () => cancelApproved(req) },
      ]
    );

  const confirmReject = async () => {
    if (!rejectTarget) return;
    const target = rejectTarget;
    setBusyId(target.leaveRequestId);
    try {
      const res = await attendanceService.rejectLeave({
        leaveRequestId: target.leaveRequestId,
        rejectionReason: rejectReason.trim() || undefined,
      });
      if (res.success) {
        Toast.show({ type: 'success', text1: res.message || 'Leave request rejected.' });
        setRejectTarget(null);
        onChanged();
      } else {
        Toast.show({ type: 'error', text1: 'Rejection failed', text2: res.message });
      }
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Rejection failed', text2: errorMessage(err, 'Unable to reject the request.') });
    } finally {
      setBusyId(null);
    }
  };

  if (!canRequest && history.length === 0 && !(canReview && pending.length > 0)) return null;

  const StatusBadge = ({ status }: { status: string }) => {
    const color = STATUS_COLORS[status] ?? t.textSecondary;
    return (
      <View style={[styles.badge, { backgroundColor: `${color}1A` }]}>
        <Text style={[styles.badgeText, { color }]}>{status}</Text>
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      {/* ── Leave Requests (own history + request button) ── */}
      {(canRequest || history.length > 0) && (
        <View style={styles.section}>
          <View style={styles.header}>
            <Umbrella size={17} color={t.textSecondary} />
            <Text style={[styles.title, { color: t.textPrimary }]}>Leave Requests</Text>
            {canRequest && (
              <TouchableOpacity onPress={openForm} style={[styles.primaryBtn, { backgroundColor: t.brand }]}>
                <Plus size={14} color="#ffffff" />
                <Text style={styles.primaryBtnText}>Request leave</Text>
              </TouchableOpacity>
            )}
          </View>

          {history.length === 0 ? (
            <Text style={[styles.empty, { color: t.textMuted }]}>No leave requests yet.</Text>
          ) : (
            history.map((req) => (
              <View
                key={req.leaveRequestId}
                style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: t.textPrimary }]}>{req.leaveTypeLabel || req.leaveType}</Text>
                    <Text style={[styles.cardSub, { color: t.textSecondary }]}>
                      {req.formattedDates} · {req.totalDays} {req.totalDays === 1 ? 'day' : 'days'}
                    </Text>
                  </View>
                  <StatusBadge status={req.status} />
                </View>
                <Text style={[styles.reason, { color: t.textPrimary }]}>{req.reason}</Text>
                {!!req.rejectionReason && (
                  <Text style={[styles.note, { color: t.textSecondary }]}>Review note: {req.rejectionReason}</Text>
                )}
                {canReview && req.status === 'Approved' && (
                  <TouchableOpacity
                    disabled={busyId !== null}
                    onPress={() => confirmCancel(req)}
                    accessibilityRole="button"
                    style={[styles.cancelBtn, { borderColor: t.border, opacity: busyId !== null ? 0.6 : 1 }]}
                  >
                    {busyId === req.leaveRequestId ? (
                      <ActivityIndicator size="small" color="#ef4444" />
                    ) : (
                      <CalendarX size={14} color="#ef4444" />
                    )}
                    <Text style={[styles.primaryBtnText, { color: '#ef4444' }]}>Cancel leave</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}
        </View>
      )}

      {/* ── Pending Leave Reviews (Attendance Management) ── */}
      {canReview && pending.length > 0 && (
        <View style={styles.section}>
          <View style={styles.header}>
            <ClipboardCheck size={17} color={t.textSecondary} />
            <Text style={[styles.title, { color: t.textPrimary }]}>Pending Leave Reviews ({pending.length})</Text>
          </View>

          {pending.map((req) => {
            const busy = busyId === req.leaveRequestId;
            return (
              <View
                key={req.leaveRequestId}
                style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: t.textPrimary }]}>{req.agentName}</Text>
                    <Text style={[styles.cardSub, { color: t.textSecondary }]}>
                      {req.leaveTypeLabel || req.leaveType} · {req.formattedDates}
                    </Text>
                  </View>
                  <StatusBadge status={req.status} />
                </View>
                <Text style={[styles.reason, { color: t.textPrimary }]}>{req.reason}</Text>
                <View style={styles.actions}>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => approve(req)}
                    style={[styles.actionBtn, { backgroundColor: '#10b981', opacity: busy ? 0.6 : 1 }]}
                  >
                    {busy ? <ActivityIndicator size="small" color="#ffffff" /> : <Check size={14} color="#ffffff" />}
                    <Text style={styles.primaryBtnText}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => {
                      setRejectReason('');
                      setRejectTarget(req);
                    }}
                    style={[styles.actionBtn, { backgroundColor: '#ef444415', opacity: busy ? 0.6 : 1 }]}
                  >
                    <X size={14} color="#ef4444" />
                    <Text style={[styles.primaryBtnText, { color: '#ef4444' }]}>Reject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* ── Request leave form ── */}
      <Modal visible={showForm} transparent animationType="slide" onRequestClose={() => setShowForm(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => !submitting && setShowForm(false)} />
          <View style={[styles.sheet, { backgroundColor: t.cardBg }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: t.textPrimary }]}>Request leave</Text>
              <TouchableOpacity onPress={() => setShowForm(false)} disabled={submitting}>
                <X size={20} color={t.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
              <View style={{ gap: 6 }}>
                <Text style={[styles.label, { color: t.textSecondary }]}>Leave type</Text>
                <View style={styles.chips}>
                  {leaveTypes.map((type) => {
                    const active = type.value === leaveType;
                    return (
                      <TouchableOpacity
                        key={type.value}
                        onPress={() => {
                          setLeaveType(type.value);
                          if (type.value === 'WeeklyOff') setToDate(fromDate);
                        }}
                        style={[
                          styles.chip,
                          {
                            borderColor: active ? t.textPrimary : t.border,
                            backgroundColor: active ? t.inputBg : 'transparent',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? t.textPrimary : t.textSecondary, fontWeight: active ? '700' : '500' },
                          ]}
                        >
                          {type.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.dateRow}>
                <View style={{ flex: 1 }}>
                  <DateFieldButton t={t} label={isWeeklyOff ? 'Date' : 'From'} value={fromDate} onPress={() => setPicker('from')} />
                </View>
                {!isWeeklyOff && (
                  <View style={{ flex: 1 }}>
                    <DateFieldButton t={t} label="To" value={toDate} onPress={() => setPicker('to')} />
                  </View>
                )}
              </View>
              {isWeeklyOff && (
                <Text style={[styles.hint, { color: t.textMuted }]}>A weekly-off request must be for one date.</Text>
              )}

              <View style={{ gap: 6 }}>
                <Text style={[styles.label, { color: t.textSecondary }]}>Reason</Text>
                <TextInput
                  value={reason}
                  onChangeText={setReason}
                  maxLength={500}
                  multiline
                  placeholder="Reason for the leave"
                  placeholderTextColor={t.textMuted}
                  style={[styles.input, { backgroundColor: t.inputBg, borderColor: t.border, color: t.textPrimary }]}
                />
                <Text style={[styles.hint, { color: t.textMuted, textAlign: 'right' }]}>{reason.length}/500</Text>
              </View>

              <TouchableOpacity
                onPress={submitRequest}
                disabled={submitting}
                style={[styles.submitBtn, { backgroundColor: t.brand, opacity: submitting ? 0.7 : 1 }]}
              >
                {submitting ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.submitText}>Request leave</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>

        <DatePickerModal
          t={t}
          visible={picker !== null}
          title={picker === 'to' ? 'Leave to' : 'Leave from'}
          value={picker === 'to' ? toDate : fromDate}
          minDate={picker === 'to' ? fromDate ?? undefined : undefined}
          onCancel={() => setPicker(null)}
          onConfirm={(iso) => {
            if (picker === 'from') {
              setFromDate(iso);
              if (isWeeklyOff || !toDate || toDate < iso) setToDate(iso);
            } else {
              setToDate(iso);
            }
            setPicker(null);
          }}
        />
      </Modal>

      {/* ── Reject with optional note ── */}
      <Modal visible={!!rejectTarget} transparent animationType="fade" onRequestClose={() => setRejectTarget(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.centerOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => busyId === null && setRejectTarget(null)} />
          <View style={[styles.dialog, { backgroundColor: t.cardBg }]}>
            <Text style={[styles.sheetTitle, { color: t.textPrimary }]}>Reject leave request</Text>
            {rejectTarget && (
              <Text style={[styles.cardSub, { color: t.textSecondary }]}>
                {rejectTarget.agentName} · {rejectTarget.leaveTypeLabel} · {rejectTarget.formattedDates}
              </Text>
            )}
            <TextInput
              value={rejectReason}
              onChangeText={setRejectReason}
              maxLength={500}
              multiline
              placeholder="Rejected by administrator"
              placeholderTextColor={t.textMuted}
              style={[styles.input, { backgroundColor: t.inputBg, borderColor: t.border, color: t.textPrimary }]}
            />
            <View style={styles.actions}>
              <TouchableOpacity
                onPress={() => setRejectTarget(null)}
                disabled={busyId !== null}
                style={[styles.actionBtn, { borderWidth: 1, borderColor: t.border }]}
              >
                <Text style={[styles.primaryBtnText, { color: t.textPrimary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmReject}
                disabled={busyId !== null}
                style={[styles.actionBtn, { backgroundColor: '#ef4444', opacity: busyId !== null ? 0.7 : 1 }]}
              >
                {busyId !== null ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.primaryBtnText}>Reject</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  section: { gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 13, fontWeight: '800', flex: 1 },
  empty: { fontSize: 12, paddingVertical: 4 },
  card: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 6 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontSize: 13, fontWeight: '700' },
  cardSub: { fontSize: 11, marginTop: 1 },
  reason: { fontSize: 12 },
  note: { fontSize: 11, fontStyle: 'italic' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, alignSelf: 'flex-start' },
  badgeText: { fontSize: 10, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 4,
  },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 4,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  primaryBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  centerOverlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, paddingBottom: 28, maxHeight: '90%', gap: 14 },
  dialog: { borderRadius: 16, padding: 18, gap: 12 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { fontSize: 16, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 11 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 12 },
  dateRow: { flexDirection: 'row', gap: 10 },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, minHeight: 70, textAlignVertical: 'top', fontSize: 13 },
  submitBtn: { borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  submitText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
});
