import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Platform,
  KeyboardAvoidingView,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import { FormSelect } from '../../../admin/components/FormSelect';
import { AgentsService } from '../../../admin/services/Agentservice';
import { useAgents, useAgent, useAgentDropdowns, useOnboardAgent, useUpdateAgent } from '../../../admin/hooks/useAgents';
import * as ImagePicker from 'expo-image-picker';
import { optimizePickerResult } from '../../../utils/imageOptimizer';
import { photoLibraryAccess } from '../../../utils/photoLibraryAccess';
import * as DocumentPicker from 'expo-document-picker';
import Toast from 'react-native-toast-message';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import {
  ArrowLeft,
  ChevronDown,
  Paperclip,
  Trash2,
  Check,
  Plus,
  FileText,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Camera,
  Image as ImageIcon,
  X,
} from 'lucide-react-native';

interface PendingDoc {
  uri: string;
  fileName: string;
  fileSize: number;
  type: string;
  customName: string;
  documentType: string;
}

export default function CreateAgentScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!id;

  const { isDark } = useTheme();
  const adminTheme = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();

  // Form States
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    roleName: 'Agent',
    email: '',
    phone: '',
    address: '',
    agentType: 'Salary',
    salary: '',
    commissionRules: 'None (0% of sale)',
  });

  const [pendingDocs, setPendingDocs] = useState<PendingDoc[]>([]);
  const [existingDocs, setExistingDocs] = useState<any[]>([]);

  // TanStack Query dropdown selections
  const { data: dropdownData, isLoading: loadingDropdowns } = useAgentDropdowns();
  const agentTypes = dropdownData?.data?.agentTypes || ['Salary', 'Hybrid', 'Commission'];
  const commissionRules = dropdownData?.data?.commissionRules || ['None (0% of sale)'];
  const [roleOpen, setRoleOpen] = useState(false);

  // Web parity: AgentController.CheckCanOnboard — block onboarding when plan/subscription limits are reached
  useEffect(() => {
    if (isEdit) return;
    let cancelled = false;
    AgentsService.checkCanOnboard()
      .then((res) => {
        if (cancelled || !res?.data || res.data.allowed) return;
        Alert.alert('Cannot Onboard Agent', res.message || 'Agent limit reached.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      })
      .catch(() => {}); // server still enforces limits on submit
    return () => {
      cancelled = true;
    };
  }, [isEdit, router]);

  // Detail query for edit mode (only triggers if isEdit is true)
  const { data: agentDetailRes, isLoading: loadingDetails } = useAgent(isEdit ? id : undefined);
  const agentData = agentDetailRes?.data;

  // Populate form details in edit mode
  useEffect(() => {
    if (isEdit && agentData) {
      setForm({
        fullName: agentData.fullName || '',
        username: agentData.username || agentData.fullName || '',
        roleName: agentData.roleName || 'Agent',
        email: agentData.email || '',
        phone: agentData.phone || '',
        address: agentData.address || '',
        agentType: agentData.agentType || 'Salary',
        salary: agentData.salary != null ? agentData.salary.toString() : '',
        commissionRules: agentData.commissionRules || 'None (0% of sale)',
      });
      setExistingDocs(agentData.agentDocuments || []);
    }
  }, [isEdit, agentData]);

  // Mutations
  const onboardMutation = useOnboardAgent();
  const updateMutation = useUpdateAgent();
  const [checkingEmail, setCheckingEmail] = useState(false);
  const isSubmitting = checkingEmail || onboardMutation.isPending || updateMutation.isPending;

  // Modal Open States
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [pickerModalOpen, setPickerModalOpen] = useState(false);

  // Document types for selector
  const DOC_TYPES = ['Aadhar', 'PAN', 'Resume', 'License', 'Others'];

  // Theme values
  const bgColor = adminTheme.primaryBg;
  const cardBg = adminTheme.cardBg;
  const textColor = adminTheme.textPrimary;
  const subTextColor = adminTheme.textSecondary;
  const borderCol = adminTheme.border;
  const inputBg = adminTheme.inputBg;
  const brandColor = adminTheme.brand;

  // 1. Pick PDF / Word Document
  const handlePickDocument = async () => {
    setPickerModalOpen(false);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'image/*',
          'text/plain',
        ],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const file = result.assets[0];
        const newFile: PendingDoc = {
          uri: file.uri,
          fileName: file.name || `doc_${Date.now()}.pdf`,
          fileSize: file.size || 0,
          type: file.mimeType || 'application/pdf',
          customName: '',
          documentType: 'Aadhar',
        };
        setPendingDocs((prev) => [...prev, newFile]);
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to select document.');
    }
  };

  // 2. Pick Image from Gallery
  const handlePickImage = async () => {
    setPickerModalOpen(false);
    try {
      const permission = await photoLibraryAccess();
      if (!permission.granted) {
        Alert.alert('Permission Denied', 'We need photo library permission to upload images.');
        return;
      }

      const result = await optimizePickerResult(await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
      }));

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const newFile: PendingDoc = {
          uri: asset.uri,
          fileName: asset.fileName || `photo_${Date.now()}.jpg`,
          fileSize: asset.fileSize || 0,
          type: asset.mimeType || 'image/jpeg',
          customName: '',
          documentType: 'Aadhar',
        };
        setPendingDocs((prev) => [...prev, newFile]);
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to select photo.');
    }
  };

  // 3. Take Photo with Camera
  const handleTakePhoto = async () => {
    setPickerModalOpen(false);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Denied', 'We need camera permission to take document photos.');
        return;
      }

      const result = await optimizePickerResult(await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.8,
      }));

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const newFile: PendingDoc = {
          uri: asset.uri,
          fileName: `camera_${Date.now()}.jpg`,
          fileSize: asset.fileSize || 0,
          type: asset.mimeType || 'image/jpeg',
          customName: '',
          documentType: 'Aadhar',
        };
        setPendingDocs((prev) => [...prev, newFile]);
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to capture photo.');
    }
  };

  const handleRemovePendingDoc = (index: number) => {
    setPendingDocs((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdatePendingDoc = (index: number, key: 'customName' | 'documentType', value: string) => {
    setPendingDocs((prev) =>
      prev.map((doc, idx) => (idx === index ? { ...doc, [key]: value } : doc))
    );
  };

  // Web Agent/List: Salary is required for Salary and Hybrid, Commission for Commission and Hybrid
  const needsSalary = form.agentType === 'Salary' || form.agentType === 'Hybrid';
  const needsCommission = form.agentType === 'Commission' || form.agentType === 'Hybrid';

  const handleSubmit = async () => {
    // Form Validations
    if (!form.fullName.trim()) {
      Alert.alert('Validation Error', 'Please enter the agent\'s full name.');
      return;
    }
    if (!form.username.trim()) {
      Alert.alert('Validation Error', 'Please enter the login username.');
      return;
    }
    if (!form.email.trim() || !form.email.includes('@')) {
      Alert.alert('Validation Error', 'Please enter a valid email address.');
      return;
    }
    const cleanPhone = form.phone.replace(/[^0-9]/g, '');
    if (cleanPhone.length !== 10) {
      Alert.alert('Validation Error', 'Phone number must be exactly 10 digits.');
      return;
    }
    if (needsSalary && !(form.salary.trim() && parseFloat(form.salary) >= 0)) {
      Alert.alert('Validation Error', 'Please enter the salary.');
      return;
    }
    if (needsCommission && !form.commissionRules) {
      Alert.alert('Validation Error', 'Please select the commission.');
      return;
    }

    // Tell the user before the documents are uploaded. If the check itself fails, the save decides.
    setCheckingEmail(true);
    const emailTaken = await AgentsService.emailExists(form.email.trim(), isEdit ? id : undefined).catch(() => false);
    setCheckingEmail(false);
    if (emailTaken) {
      Alert.alert('Email already in use', 'Another account uses this email address. Enter a different one.');
      return;
    }

    try {
      const salaryVal = parseFloat(form.salary);
      const computedSalary =
        (form.agentType === 'Salary' || form.agentType === 'Hybrid') && !isNaN(salaryVal)
          ? salaryVal
          : 0;

      // 1. JSON Payload Model
      const payload: any = {
        fullName: form.fullName.trim(),
        username: form.username.trim(),
        roleName: isEdit && form.roleName !== agentData?.roleName ? form.roleName : undefined,
        email: form.email.trim(),
        phone: cleanPhone,
        address: form.address.trim(),
        agentType: form.agentType,
        salary: computedSalary,
        commissionRules: form.commissionRules || 'None (0% of sale)',
      };

      // 2. FormData Model (Single key format matching C# AgentOnboardRequest / AgentUpdateRequest)
      const formData = new FormData();
      formData.append('FullName', form.fullName.trim());
      formData.append('Username', form.username.trim());
      if (isEdit && form.roleName !== agentData?.roleName) formData.append('RoleName', form.roleName);
      formData.append('Email', form.email.trim());
      formData.append('Phone', cleanPhone);
      if (form.address.trim()) {
        formData.append('Address', form.address.trim());
      }
      formData.append('AgentType', form.agentType);
      formData.append('Salary', computedSalary.toString());
      formData.append('CommissionRules', form.commissionRules || 'None (0% of sale)');

      // Append files for multipart upload support
      pendingDocs.forEach((doc) => {
        formData.append('DocumentFiles', {
          uri: Platform.OS === 'android' ? doc.uri : doc.uri.replace('file://', ''),
          name: doc.fileName,
          type: doc.type,
        } as any);

        formData.append('DocumentNames', doc.customName.trim() || doc.fileName);
        formData.append('DocumentTypes', doc.documentType);
      });

      let res: any;
      if (isEdit && id) {
        res = await updateMutation.mutateAsync({ id, payload, formData });
      } else {
        res = await onboardMutation.mutateAsync({ payload, formData });
      }

      // Check success across ASP.NET Core response wrappers
      const isSuccess =
        res?.success !== false &&
        (res?.success === true ||
          res?.Success === true ||
          res?.status === 200 ||
          res?.statusCode === 200 ||
          res?.agentId != null ||
          res?.id != null ||
          res?.agent != null ||
          res?.data != null ||
          !!res);

      if (isSuccess) {
        // Upload any pending documents if agent was created/updated and has an ID
        const targetAgentId =
          id ||
          res?.data?.agentId ||
          res?.agentId ||
          res?.data?.id ||
          res?.id ||
          res?.agent?.agentId ||
          res?.agent?.id;

        if (targetAgentId && pendingDocs.length > 0) {
          for (const doc of pendingDocs) {
            try {
              await AgentsService.uploadDocument(
                targetAgentId,
                doc.uri,
                doc.fileName,
                doc.type,
                doc.customName.trim() || doc.fileName,
                doc.documentType
              );
            } catch (uploadErr) {
              console.warn('Doc upload fallback error:', uploadErr);
            }
          }
        }

        Toast.show({
          type: 'success',
          text1: 'Success',
          text2: isEdit ? 'Agent updated successfully' : 'Agent onboarded successfully',
        });
        setTimeout(() => {
          router.back();
        }, 250);
      } else {
        Alert.alert('Error', res?.message || 'Failed to save agent details.');
      }
    } catch (err: any) {
      console.error('Submit Failed:', err);
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.Message ||
        err?.message ||
        'Failed to save agent. Please try again.';
      Alert.alert('Error', msg);
    }
  };

  const getStatusConfig = (statusStr: string) => {
    switch (statusStr.toLowerCase()) {
      case 'approved':
        return { bg: '#10b98115', color: '#10b981', icon: CheckCircle2 };
      case 'rejected':
        return { bg: '#ef444415', color: '#ef4444', icon: XCircle };
      default:
        return { bg: '#eab30815', color: '#eab308', icon: AlertCircle };
    }
  };

  if (isEdit && loadingDetails && !agentData) {
    return (
      <View style={{ flex: 1, backgroundColor: bgColor, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={brandColor} />
        <Text style={{ color: subTextColor, marginTop: 12, fontSize: 13 }}>Loading agent details...</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, marginBottom:40, backgroundColor: bgColor }}>
      {/* Navbar Title Row */}
      <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: cardBg,
        borderBottomWidth: 1,
        borderBottomColor: borderCol,
        gap: 12
      }}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: inputBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ArrowLeft size={20} color={textColor} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: textColor }}>
            {isEdit ? 'Edit Agent' : 'Onboard New Agent'}
          </Text>
          <Text style={{ fontSize: 10, color: subTextColor, marginTop: 1 }}>
            {isEdit ? 'Update details or verify attachments' : 'Provide details and verify files'}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: Math.max(bottomSpacing, 110), flexGrow: 1, gap: 16 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
        {/* Form Card */}
        <View style={{ backgroundColor: cardBg, borderRadius: 16, borderWidth: 1, borderColor: borderCol, padding: 16, gap: 14 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: textColor, borderBottomWidth: 1, borderBottomColor: borderCol, paddingBottom: 8, marginBottom: 4 }}>
            Agent Information
          </Text>

          {/* Full Name */}
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: subTextColor }}>FULL NAME *</Text>
            <TextInput
              style={{
                height: 44,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: borderCol,
                paddingHorizontal: 12,
                color: textColor,
                fontSize: 13,
                backgroundColor: inputBg
              }}
              placeholder="e.g. John Doe"
              placeholderTextColor={subTextColor}
              value={form.fullName}
              onChangeText={(val) => setForm({ ...form, fullName: val })}
            />
          </View>

          {/* Username */}
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: subTextColor }}>USERNAME *</Text>
            <TextInput
              style={{
                height: 44,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: borderCol,
                paddingHorizontal: 12,
                color: textColor,
                fontSize: 13,
                backgroundColor: inputBg
              }}
              placeholder="Login username"
              placeholderTextColor={subTextColor}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={256}
              value={form.username}
              onChangeText={(val) => setForm({ ...form, username: val })}
            />
          </View>

          {/* Role: as on the web, a new agent is always "Agent" and the edit form can change it */}
          <FormSelect
            label="ROLE NAME"
            required
            value={form.roleName}
            options={[...new Set(isEdit ? [form.roleName, ...(agentData?.roleOptions || dropdownData?.data?.roles || [])] : ['Agent'])]
              .map((role) => ({ value: role, label: role }))}
            placeholder="Select a role name"
            open={roleOpen}
            onToggle={() => setRoleOpen(!roleOpen)}
            onChange={(roleName) => { setForm({ ...form, roleName }); setRoleOpen(false); }}
            hint={isEdit ? undefined : 'You can change the role after adding the agent.'}
          />

          {/* Email */}
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: subTextColor }}>EMAIL ADDRESS *</Text>
            <TextInput
              style={{
                height: 44,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: borderCol,
                paddingHorizontal: 12,
                color: textColor,
                fontSize: 13,
                backgroundColor: inputBg
              }}
              placeholder="e.g. john@company.com"
              placeholderTextColor={subTextColor}
              keyboardType="email-address"
              autoCapitalize="none"
              value={form.email}
              onChangeText={(val) => setForm({ ...form, email: val })}
            />
          </View>

          {/* Phone */}
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: subTextColor }}>PHONE NUMBER (10 DIGITS) *</Text>
            <TextInput
              style={{
                height: 44,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: borderCol,
                paddingHorizontal: 12,
                color: textColor,
                fontSize: 13,
                backgroundColor: inputBg
              }}
              placeholder="e.g. 9876543210"
              placeholderTextColor={subTextColor}
              keyboardType="phone-pad"
              maxLength={10}
              value={form.phone}
              onChangeText={(val) => setForm({ ...form, phone: val })}
            />
          </View>

          {/* Address */}
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: subTextColor }}>ADDRESS / LOCATION</Text>
            <TextInput
              style={{
                height: 44,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: borderCol,
                paddingHorizontal: 12,
                color: textColor,
                fontSize: 13,
                backgroundColor: inputBg
              }}
              placeholder="e.g. Hyderabad, India"
              placeholderTextColor={subTextColor}
              value={form.address}
              onChangeText={(val) => setForm({ ...form, address: val })}
            />
          </View>

          {/* Agent Type dropdown */}
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: subTextColor }}>AGENT TYPE *</Text>
            {loadingDropdowns ? (
              <ActivityIndicator size="small" color={brandColor} style={{ alignSelf: 'flex-start' }} />
            ) : (
              <TouchableOpacity
                onPress={() => setTypeModalOpen(true)}
                style={{
                  height: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: borderCol,
                  paddingHorizontal: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: inputBg
                }}
              >
                <Text style={{ color: textColor, fontSize: 13 }}>{form.agentType}</Text>
                <ChevronDown size={14} color={subTextColor} />
              </TouchableOpacity>
            )}
          </View>

          {/* Salary (Visible only if type is Salary or Hybrid) */}
          {(form.agentType === 'Salary' || form.agentType === 'Hybrid') && (
            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: subTextColor }}>SALARY (INR) *</Text>
              <TextInput
                style={{
                  height: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: borderCol,
                  paddingHorizontal: 12,
                  color: textColor,
                  fontSize: 13,
                  backgroundColor: inputBg
                }}
                placeholder="e.g. 25000"
                placeholderTextColor={subTextColor}
                keyboardType="numeric"
                value={form.salary}
                onChangeText={(val) => setForm({ ...form, salary: val })}
              />
            </View>
          )}

          {/* Commission Rules dropdown */}
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: subTextColor }}>COMMISSION RULES{needsCommission ? ' *' : ''}</Text>
            {loadingDropdowns ? (
              <ActivityIndicator size="small" color={brandColor} style={{ alignSelf: 'flex-start' }} />
            ) : (
              <TouchableOpacity
                onPress={() => setRulesModalOpen(true)}
                style={{
                  height: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: borderCol,
                  paddingHorizontal: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: inputBg
                }}
              >
                <Text style={{ color: textColor, fontSize: 13 }} numberOfLines={1}>
                  {form.commissionRules}
                </Text>
                <ChevronDown size={14} color={subTextColor} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Existing Documents Card (Only shown in Edit mode) */}
        {isEdit && existingDocs.length > 0 && (
          <View style={{ backgroundColor: cardBg, borderRadius: 16, borderWidth: 1, borderColor: borderCol, padding: 16, gap: 12 }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: textColor, borderBottomWidth: 1, borderBottomColor: borderCol, paddingBottom: 8 }}>
              Uploaded Verification Documents
            </Text>
            {existingDocs.map((doc) => {
              const statusConfig = getStatusConfig(doc.verificationStatus);
              const StatusIcon = statusConfig.icon;
              return (
                <View
                  key={doc.documentId}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    padding: 10,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: borderCol,
                    backgroundColor: bgColor,
                    gap: 10
                  }}
                >
                  <FileText size={20} color={brandColor} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>{doc.documentName}</Text>
                    <Text style={{ fontSize: 10, color: subTextColor, marginTop: 1 }}>
                      Type: {doc.documentType} | Size: {(doc.fileSize / 1024).toFixed(1)} KB
                    </Text>
                    {doc.rejectionReason && (
                      <Text style={{ fontSize: 9, color: '#ef4444', fontWeight: '500', marginTop: 2 }}>
                        Reason: {doc.rejectionReason}
                      </Text>
                    )}
                  </View>
                  <View style={{
                    backgroundColor: statusConfig.bg,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 8,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4
                  }}>
                    <StatusIcon size={9} color={statusConfig.color} />
                    <Text style={{ color: statusConfig.color, fontSize: 8, fontWeight: '700', textTransform: 'uppercase' }}>
                      {doc.verificationStatus}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Attachment Card */}
        <View style={{ backgroundColor: cardBg, borderRadius: 16, borderWidth: 1, borderColor: borderCol, padding: 16, gap: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: borderCol, paddingBottom: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: textColor }}>
              Verification Attachments
            </Text>
            <TouchableOpacity
              onPress={() => setPickerModalOpen(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: `${brandColor}15`,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 12,
                gap: 5
              }}
            >
              <Plus size={14} color={brandColor} />
              <Text style={{ color: brandColor, fontSize: 11, fontWeight: '700' }}>Add Document / Photo</Text>
            </TouchableOpacity>
          </View>

          {pendingDocs.length === 0 ? (
            <TouchableOpacity
              onPress={() => setPickerModalOpen(true)}
              style={{
                paddingVertical: 22,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: borderCol,
                borderStyle: 'dashed',
                borderRadius: 12,
                backgroundColor: inputBg,
                gap: 8
              }}
            >
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: `${brandColor}15`, alignItems: 'center', justifyContent: 'center' }}>
                  <FileText size={18} color={brandColor} />
                </View>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#3b82f615', alignItems: 'center', justifyContent: 'center' }}>
                  <ImageIcon size={18} color="#3b82f6" />
                </View>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#10b98115', alignItems: 'center', justifyContent: 'center' }}>
                  <Camera size={18} color="#10b981" />
                </View>
              </View>
              <Text style={{ color: textColor, fontSize: 13, fontWeight: '700' }}>
                Upload PDF Document or Photo
              </Text>
              <Text style={{ color: subTextColor, fontSize: 11, textAlign: 'center' }}>
                Tap here to pick PDF, DOCX, Gallery image, or take Camera photo
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={{ gap: 12 }}>
              {pendingDocs.map((doc, index) => {
                const isPdf = doc.type?.includes('pdf') || doc.fileName?.toLowerCase().endsWith('.pdf');
                return (
                  <View
                    key={index}
                    style={{
                      backgroundColor: bgColor,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: borderCol,
                      padding: 12,
                      gap: 10
                    }}
                  >
                    {/* File title & Remove */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                        {isPdf ? (
                          <FileText size={16} color="#ef4444" />
                        ) : (
                          <ImageIcon size={16} color="#3b82f6" />
                        )}
                        <Text style={{ fontSize: 12, color: textColor, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                          {doc.fileName}
                        </Text>
                      </View>
                      <TouchableOpacity onPress={() => handleRemovePendingDoc(index)} style={{ padding: 4 }}>
                        <Trash2 size={14} color="#ef4444" />
                      </TouchableOpacity>
                    </View>

                    {/* Document Display Name */}
                    <View style={{ gap: 4 }}>
                      <Text style={{ fontSize: 9, fontWeight: '700', color: subTextColor }}>DISPLAY NAME</Text>
                      <TextInput
                        style={{
                          height: 36,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: borderCol,
                          paddingHorizontal: 10,
                          color: textColor,
                          fontSize: 12,
                          backgroundColor: cardBg
                        }}
                        placeholder="e.g. Aadhar Front, Resume"
                        placeholderTextColor={subTextColor}
                        value={doc.customName}
                        onChangeText={(val) => handleUpdatePendingDoc(index, 'customName', val)}
                      />
                    </View>

                    {/* Document Category selectors */}
                    <View style={{ gap: 4 }}>
                      <Text style={{ fontSize: 9, fontWeight: '700', color: subTextColor }}>DOCUMENT TYPE</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {DOC_TYPES.map((dt) => (
                          <TouchableOpacity
                            key={dt}
                            onPress={() => handleUpdatePendingDoc(index, 'documentType', dt)}
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 8,
                              backgroundColor: doc.documentType === dt ? brandColor : cardBg,
                              borderWidth: 1,
                              borderColor: borderCol
                            }}
                          >
                            <Text style={{ fontSize: 9, fontWeight: '700', color: doc.documentType === dt ? '#ffffff' : textColor }}>
                              {dt}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Submit button */}
        <TouchableOpacity
          onPress={handleSubmit}
          disabled={isSubmitting}
          style={{
            height: 48,
            backgroundColor: brandColor,
            borderRadius: 12,
            justifyContent: 'center',
            alignItems: 'center',
            marginTop: 8,
            opacity: isSubmitting ? 0.7 : 1,
            flexDirection: 'row',
            gap: 8
          }}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Check size={18} color="#ffffff" />
          )}
          <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '700' }}>
            {isSubmitting ? 'Submitting Details...' : isEdit ? 'Update Agent details' : 'Complete Onboarding'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>

      {/* ── Dropdowns Selection Modals ── */}

      {/* Agent Type Modal */}
      <Modal visible={typeModalOpen} transparent animationType="fade">
        <TouchableOpacity activeOpacity={1} onPress={() => setTypeModalOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '88%', maxWidth: 320, backgroundColor: cardBg, borderRadius: 16, borderWidth: 1, borderColor: borderCol, paddingVertical: 8 }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: subTextColor, paddingHorizontal: 16, paddingVertical: 8, textTransform: 'uppercase' }}>
              Select Agent Type
            </Text>
            {agentTypes.map((typeStr: string) => (
              <TouchableOpacity
                key={typeStr}
                onPress={() => {
                  setForm({ ...form, agentType: typeStr });
                  setTypeModalOpen(false);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  backgroundColor: form.agentType === typeStr ? borderCol : 'transparent'
                }}
              >
                <Text style={{ color: textColor, fontSize: 13 }}>{typeStr}</Text>
                {form.agentType === typeStr && <Check size={14} color={brandColor} />}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Commission Rules Modal */}
      <Modal visible={rulesModalOpen} transparent animationType="fade">
        <TouchableOpacity activeOpacity={1} onPress={() => setRulesModalOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '88%', maxWidth: 320, maxHeight: 400, backgroundColor: cardBg, borderRadius: 16, borderWidth: 1, borderColor: borderCol, paddingVertical: 8 }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: subTextColor, paddingHorizontal: 16, paddingVertical: 8, textTransform: 'uppercase' }}>
              Select Commission Rule
            </Text>
            <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={true}>
              {commissionRules.map((ruleStr: string) => (
                <TouchableOpacity
                  key={ruleStr}
                  onPress={() => {
                    setForm({ ...form, commissionRules: ruleStr });
                    setRulesModalOpen(false);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    backgroundColor: form.commissionRules === ruleStr ? borderCol : 'transparent'
                  }}
                >
                  <Text style={{ color: textColor, fontSize: 13, flex: 1 }} numberOfLines={1}>{ruleStr}</Text>
                  {form.commissionRules === ruleStr && <Check size={14} color={brandColor} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── Document / Photo Source Picker Modal ── */}
      <Modal visible={pickerModalOpen} transparent animationType="fade">
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setPickerModalOpen(false)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.5)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 320,
              backgroundColor: cardBg,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: borderCol,
              padding: 18,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 4 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: textColor }}>Select File Source</Text>
              <TouchableOpacity onPress={() => setPickerModalOpen(false)} style={{ padding: 4 }}>
                <X size={16} color={subTextColor} />
              </TouchableOpacity>
            </View>

            {/* Document Picker Option */}
            <TouchableOpacity
              onPress={handlePickDocument}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: inputBg,
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: borderCol,
              }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: `${brandColor}15`, alignItems: 'center', justifyContent: 'center' }}>
                <FileText size={20} color={brandColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: textColor }}>Document (PDF / Word)</Text>
                <Text style={{ fontSize: 10, color: subTextColor, marginTop: 1 }}>Browse PDF, DOC, DOCX files</Text>
              </View>
            </TouchableOpacity>

            {/* Photo Gallery Option */}
            <TouchableOpacity
              onPress={handlePickImage}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: inputBg,
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: borderCol,
              }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#3b82f615', alignItems: 'center', justifyContent: 'center' }}>
                <ImageIcon size={20} color="#3b82f6" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: textColor }}>Photo Gallery</Text>
                <Text style={{ fontSize: 10, color: subTextColor, marginTop: 1 }}>Choose an image from gallery</Text>
              </View>
            </TouchableOpacity>

            {/* Camera Option */}
            <TouchableOpacity
              onPress={handleTakePhoto}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: inputBg,
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: borderCol,
              }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#10b98115', alignItems: 'center', justifyContent: 'center' }}>
                <Camera size={20} color="#10b981" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: textColor }}>Take Photo</Text>
                <Text style={{ fontSize: 10, color: subTextColor, marginTop: 1 }}>Capture document with camera</Text>
              </View>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}
