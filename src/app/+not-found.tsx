import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Compass } from 'lucide-react-native';
import ScreenHeader from '../admin/components/ScreenHeader';
import { useTheme } from '../contexts/ThemeContext';
import { getAdminTheme } from '../theme/adminTheme';
import { useAuthStore } from '../auth/store/authStore';
import { postLoginRoute } from '../auth/utils/postLoginRoute';

/**
 * Replaces expo-router's raw "Unmatched Route" page. Reached when a link points at a screen this app
 * version doesn't have — typically a new report or menu item the server already lists for a newer app.
 */
export default function NotFoundScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);

  const goHome = () => router.replace((isAuthenticated ? postLoginRoute(user) : '/main-login') as any);
  const goBack = () => (router.canGoBack() ? router.back() : goHome());

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader title="Page not available" onBack={goBack} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingBottom: 48 }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.cardBg,
            borderWidth: 1,
            borderColor: t.border,
          }}
        >
          <Compass size={28} color={t.textMuted} />
        </View>
        <Text style={{ marginTop: 20, fontSize: 18, fontWeight: '700', color: t.textPrimary, textAlign: 'center' }}>
          {"This page isn't in your app version"}
        </Text>
        <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, color: t.textMuted, textAlign: 'center' }}>
          Update the app from the Play Store or App Store to open it. Everything else keeps working.
        </Text>
        <TouchableOpacity
          onPress={goHome}
          activeOpacity={0.85}
          accessibilityRole="button"
          style={{ marginTop: 24, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, backgroundColor: t.brand }}
        >
          <Text style={{ color: '#ffffff', fontSize: 15, fontWeight: '700' }}>Go to home</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
