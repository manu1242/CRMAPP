import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Banknote,
  BookOpen,
  Briefcase,
  Building2,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  LayoutGrid,
  Receipt,
  Search,
  SearchX,
  StickyNote,
  TrendingUp,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';
import { useDebounce } from '../../hooks/useDebounce';
import { useBottomNavSpacing } from '../../hooks/useBottomNavSpacing';
import { usePermissionStore } from '../../authorization/store/permissionStore';
import { resultRoute, SearchResult, SearchService } from './searchService';

/** Result type (web SearchResult.Type) → icon and group title. */
const TYPE_META: Record<string, { icon: any; group: string }> = {
  Lead: { icon: User, group: 'Leads' },
  Note: { icon: StickyNote, group: 'Notes' },
  Document: { icon: FileText, group: 'Documents' },
  Property: { icon: Building2, group: 'Properties' },
  Agent: { icon: Users, group: 'Agents' },
  Employee: { icon: Users, group: 'Employees' },
  'Channel Partner': { icon: Briefcase, group: 'Channel partners' },
  Booking: { icon: BookOpen, group: 'Bookings' },
  Quotation: { icon: FileText, group: 'Quotations' },
  Invoice: { icon: Receipt, group: 'Invoices' },
  Payment: { icon: CreditCard, group: 'Payments' },
  Expense: { icon: Banknote, group: 'Expenses' },
  Revenue: { icon: TrendingUp, group: 'Revenue' },
  Page: { icon: LayoutGrid, group: 'Pages' },
};
const metaOf = (type: string) => TYPE_META[type] ?? { icon: Search, group: type };

interface Row {
  result: SearchResult;
  route: string;
}

/** Web header "Global search" for the app: clean minimalist search screen with bottom nav clearance. */
export function GlobalSearchScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const canSeeRoute = usePermissionStore((s) => s.canSeeRoute);
  const [input, setInput] = useState('');
  const term = useDebounce(input.trim(), 300);

  const recent = useQuery({
    queryKey: ['globalSearchRecent'],
    queryFn: () => SearchService.recent(),
    select: (res) => res.data?.searches ?? [],
    staleTime: 60 * 1000,
  });

  const search = useQuery({
    queryKey: ['globalSearch', term],
    queryFn: ({ signal }) => SearchService.search(term, signal),
    select: (res) => res.data?.results ?? [],
    enabled: term.length > 0,
    staleTime: 30 * 1000,
  });

  // Group by type; only results the app can open (and pages the role may see)
  const sections = useMemo(() => {
    const groups = new Map<string, Row[]>();
    (search.data ?? []).forEach((result) => {
      const route = resultRoute(result);
      if (!route) return;
      if (result.type === 'Page' && !canSeeRoute(route)) return;
      const group = metaOf(result.type).group;
      if (!groups.has(group)) groups.set(group, []);
      if (!groups.get(group)!.some((row) => row.route === route && row.result.title === result.title)) {
        groups.get(group)!.push({ result, route });
      }
    });
    return Array.from(groups.entries()).map(([title, data]) => ({ title, data }));
  }, [search.data, canSeeRoute]);

  useEffect(() => {
    if (!term) return;
    // Remember what was searched (web SaveRecentSearch), refresh the recent list quietly
    const timer = setTimeout(() => {
      SearchService.saveRecent(term)
        .then(() => queryClient.invalidateQueries({ queryKey: ['globalSearchRecent'] }))
        .catch(() => undefined);
    }, 1200);
    return () => clearTimeout(timer);
  }, [term, queryClient]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/admin/dashboard' as any);
    }
  };

  const open = (row: Row) => router.push(row.route as any);

  const removeRecent = (value: string) => {
    queryClient.setQueryData(['globalSearchRecent'], (old: any) =>
      old?.data
        ? { ...old, data: { ...old.data, searches: (old.data.searches ?? []).filter((s: string) => s !== value) } }
        : old
    );
    SearchService.removeRecent(value).catch(() => undefined);
  };

  const showRecent = !term;
  const recentItems = recent.data ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: t.secondaryBg }}>
      {/* Clean borderless inline search header */}
      <View style={styles.bar}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back"
          activeOpacity={0.6}
        >
          <ArrowLeft size={21} color={t.textPrimary} />
        </TouchableOpacity>

        <View style={styles.inputWrap}>
          <Search size={17} color={t.textMuted} />
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Search leads, agents, bookings..."
            placeholderTextColor={t.textMuted}
            style={[styles.input, { color: t.textPrimary }]}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
          />
          {input ? (
            <TouchableOpacity
              onPress={() => setInput('')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              activeOpacity={0.6}
            >
              <X size={17} color={t.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {showRecent ? (
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: bottomSpacing,
            flexGrow: 1,
          }}
        >
          {recentItems.length ? (
            <>
              <Text style={[styles.groupTitle, { color: t.textMuted }]}>RECENT</Text>
              {recentItems.map((value) => (
                <View key={value} style={styles.recentRow}>
                  <TouchableOpacity
                    onPress={() => setInput(value)}
                    style={styles.recentMain}
                    activeOpacity={0.65}
                  >
                    <Clock size={16} color={t.textMuted} />
                    <Text style={[styles.recentText, { color: t.textPrimary }]} numberOfLines={1}>
                      {value}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => removeRecent(value)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${value}`}
                    activeOpacity={0.6}
                  >
                    <X size={15} color={t.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </>
          ) : (
            <View style={styles.state}>
              <Search size={28} color={t.textMuted} strokeWidth={1.6} />
              <Text style={[styles.stateTitle, { color: t.textPrimary }]}>Search CRM</Text>
              <Text style={[styles.stateBody, { color: t.textSecondary }]}>
                Find leads, agents, properties, bookings, invoices and pages.
              </Text>
            </View>
          )}
        </ScrollView>
      ) : search.isLoading ? (
        <View style={[styles.state, { paddingBottom: bottomSpacing }]}>
          <ActivityIndicator color={t.brand} />
          <Text style={[styles.stateBody, { color: t.textMuted, marginTop: 4 }]}>Searching…</Text>
        </View>
      ) : search.isError ? (
        <View style={[styles.state, { paddingBottom: bottomSpacing }]}>
          <WifiOff size={28} color={t.textMuted} strokeWidth={1.6} />
          <Text style={[styles.stateTitle, { color: t.textPrimary }]}>Couldn’t complete search</Text>
          <Text style={[styles.stateBody, { color: t.textSecondary }]}>
            Check your connection and try again.
          </Text>
          <TouchableOpacity
            onPress={() => search.refetch()}
            style={styles.retryBtn}
            activeOpacity={0.7}
          >
            <Text style={{ color: t.brand, fontSize: 14, fontWeight: '700' }}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(row, index) => `${row.route}-${row.result.title}-${index}`}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 8,
            paddingBottom: bottomSpacing,
            flexGrow: 1,
          }}
          renderSectionHeader={({ section }) => (
            <Text style={[styles.groupTitle, { color: t.textMuted }]}>
              {`${section.title.toUpperCase()} · ${section.data.length}`}
            </Text>
          )}
          renderItem={({ item }) => {
            const meta = metaOf(item.result.type);
            const Icon = meta.icon;
            return (
              <TouchableOpacity
                onPress={() => open(item)}
                activeOpacity={0.65}
                style={styles.row}
              >
                <Icon size={17} color={t.textSecondary} />
                <View style={styles.rowContent}>
                  <Text style={[styles.rowTitle, { color: t.textPrimary }]} numberOfLines={1}>
                    {item.result.title}
                  </Text>
                  {item.result.subtitle ? (
                    <Text style={[styles.rowSubtitle, { color: t.textSecondary }]} numberOfLines={1}>
                      {item.result.subtitle}
                    </Text>
                  ) : null}
                </View>
                <ChevronRight size={15} color={t.textMuted} />
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <View style={styles.state}>
              <SearchX size={28} color={t.textMuted} strokeWidth={1.6} />
              <Text style={[styles.stateTitle, { color: t.textPrimary }]}>{`No results for “${term}”`}</Text>
              <Text style={[styles.stateBody, { color: t.textSecondary }]}>
                Try searching by name, phone number or ID.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  backBtn: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 38,
  },
  input: {
    flex: 1,
    fontSize: 15.5,
    paddingVertical: 4,
  },
  groupTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginTop: 18,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  rowContent: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowSubtitle: {
    fontSize: 12.5,
    marginTop: 2,
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  recentMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  recentText: {
    fontSize: 14.5,
    flex: 1,
  },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    paddingHorizontal: 24,
    gap: 8,
  },
  stateTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  stateBody: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  retryBtn: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
});
