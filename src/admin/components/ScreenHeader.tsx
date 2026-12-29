import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, MoreVertical, Search, X } from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';

export interface HeaderAction {
  key: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  /** Screen-reader label. */
  label: string;
  onPress: () => void;
  /** The screen's main action (e.g. Add): the only filled, coloured button. */
  primary?: boolean;
  /** Something is applied (filters, a mode) — tinted like the Leads filter button. */
  active?: boolean;
  /** Small count badge (e.g. number of active filters). */
  badge?: number;
}

/** One row of the ⋮ menu. */
export interface HeaderMenuItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  onPress: () => void;
}

export interface HeaderSearch {
  value: string;
  onChangeText: (value: string) => void;
  onSubmit?: () => void;
  onClear?: () => void;
  placeholder: string;
}

/**
 * Shared list-screen header (Leads design): back · title (+ subtitle) · icon buttons on the right.
 * The search icon turns the whole header into a full-width search bar; ← closes it, × clears it.
 * Colours: neutral card buttons; only the primary action is filled with the brand colour, and an active
 * filter / applied search is tinted.
 */
export default function ScreenHeader({
  title,
  subtitle,
  onBack,
  actions = [],
  trailingActions = [],
  search,
  menu = [],
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  /** Buttons before the search icon (e.g. Add, Filter). */
  actions?: HeaderAction[];
  /** Buttons after the search icon (e.g. the ⋮ menu). */
  trailingActions?: HeaderAction[];
  search?: HeaderSearch;
  /** Extra actions behind a ⋮ button (shown last, only when there are items). */
  menu?: HeaderMenuItem[];
}) {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const activeBg = isDark ? '#064e3b' : '#ecfdf5';
  const [searchOpen, setSearchOpen] = useState(Boolean(search?.value));
  const [menuOpen, setMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();

  const goBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/admin/dashboard' as any)));

  const renderAction = (action: HeaderAction) => {
    const Icon = action.icon;
    const bg = action.primary ? t.brand : action.active ? activeBg : t.cardBg;
    const border = action.primary || action.active ? t.brand : t.border;
    const color = action.primary ? '#fff' : action.active ? t.brand : t.textPrimary;
    return (
      <TouchableOpacity
        key={action.key}
        onPress={action.onPress}
        style={[styles.iconBtn, { backgroundColor: bg, borderColor: border }]}
        accessibilityRole="button"
        accessibilityLabel={action.badge ? `${action.label}, ${action.badge} active` : action.label}
        activeOpacity={0.7}
      >
        <Icon size={action.primary ? 19 : 17} color={color} />
        {action.badge ? (
          <View style={[styles.badge, { backgroundColor: t.brand }]}>
            <Text style={styles.badgeText}>{action.badge}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  if (search && searchOpen) {
    return (
      <View style={styles.bar}>
        <TouchableOpacity
          onPress={() => setSearchOpen(false)}
          style={[styles.iconBtn, { backgroundColor: t.cardBg, borderColor: t.border }]}
          accessibilityRole="button"
          accessibilityLabel="Close search"
          hitSlop={6}
          activeOpacity={0.7}
        >
          <ArrowLeft size={19} color={t.textPrimary} />
        </TouchableOpacity>
        <View style={[styles.searchBox, { backgroundColor: t.cardBg, borderColor: t.brand }]}>
          <Search size={18} color={t.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: t.textPrimary }]}
            placeholder={search.placeholder}
            placeholderTextColor={t.textSecondary}
            value={search.value}
            onChangeText={search.onChangeText}
            onSubmitEditing={search.onSubmit}
            returnKeyType="search"
            autoFocus
            autoCorrect={false}
          />
          {search.value !== '' && (
            <TouchableOpacity
              onPress={search.onClear ?? (() => search.onChangeText(''))}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Clear search"
            >
              <X size={16} color={t.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  const searchApplied = !!search?.value;
  return (
    <View style={styles.bar}>
      <TouchableOpacity
        onPress={goBack}
        style={[styles.iconBtn, { backgroundColor: t.cardBg, borderColor: t.border }]}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={6}
        activeOpacity={0.7}
      >
        <ArrowLeft size={19} color={t.textPrimary} />
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, { color: t.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: t.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actions.map(renderAction)}
      {search
        ? renderAction({
            key: 'search',
            icon: Search,
            label: searchApplied ? `Search: ${search.value}` : 'Search',
            onPress: () => setSearchOpen(true),
            active: searchApplied,
          })
        : null}
      {trailingActions.map(renderAction)}
      {menu.length
        ? renderAction({ key: 'menu', icon: MoreVertical, label: 'More actions', onPress: () => setMenuOpen(true) })
        : null}

      <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: t.cardBg, paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
            <View style={[styles.handle, { backgroundColor: t.border }]} />
            {menu.map((item) => {
              const Icon = item.icon;
              return (
                <TouchableOpacity
                  key={item.key}
                  onPress={() => {
                    setMenuOpen(false);
                    item.onPress();
                  }}
                  style={[styles.menuRow, { backgroundColor: t.inputBg }]}
                  accessibilityRole="button"
                >
                  <View style={[styles.menuIcon, { backgroundColor: t.cardBg }]}>
                    <Icon size={17} color={t.textPrimary} />
                  </View>
                  <Text style={[styles.menuText, { color: t.textPrimary }]}>{item.label}</Text>
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  subtitle: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  searchBox: { flex: 1, height: 44, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10, gap: 8 },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 8 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 54, paddingHorizontal: 12, borderRadius: 14 },
  menuIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  menuText: { fontSize: 15, fontWeight: '700' },
});
