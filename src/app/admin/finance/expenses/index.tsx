import React, { useState, useEffect, useMemo } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    TextInput,
    ActivityIndicator,
    StyleSheet,
    Modal,
    Alert,
    Platform,
    KeyboardAvoidingView,
    RefreshControl,
} from 'react-native';
import {
    Plus,
    X,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Trash2,
    Edit,
    FileSpreadsheet,
    FileText,
    Coins,
    Layers,
    Calendar,
    CreditCard,
    Filter,
    TrendingDown,
    TrendingUp,
    UserCheck,
} from 'lucide-react-native';
import { DateField } from '../../../../components/DateTimeField';
import { nowInCrm } from '../../../../utils/crmDateTime';
import { useTheme } from '../../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../../hooks/useBottomNavSpacing';
import Toast from 'react-native-toast-message';
import { exportToExcel, exportToCSV } from '../../../../Services/exportService';
import {
    useExpenses,
    useRecordExpense,
    useUpdateExpense,
    useDeleteExpense,
} from '../../../../admin/hooks/useExpenses';
import { ExpenseItem } from '../../../../admin/models/ExpenseTypes';
import FilterSheet from '../../../../admin/components/FilterSheet';
import ScreenHeader from '../../../../admin/components/ScreenHeader';
import { usePermissions } from '../../../../authorization/hooks/usePermission';

// Web matching category definitions & calibrated colors
const EXPENSE_CATEGORIES = [
    { value: 'Salary', label: 'Salary / Staff Compensation', color: '#8b5cf6', bgColor: '#ede9fe' },
    { value: 'Construction', label: 'Construction / Development', color: '#0284c7', bgColor: '#e0f2fe' },
    { value: 'Legal & Registration', label: 'Legal & Registration', color: '#4f46e5', bgColor: '#e0e7ff' },
    { value: 'Agent Commission', label: 'Agent / CP Commission', color: '#ea580c', bgColor: '#ffedd5' },
    { value: 'Office', label: 'Office / Administrative', color: '#0891b2', bgColor: '#ecfeff' },
    { value: 'Land', label: 'Land cost / Purchase price', color: '#1d4ed8', bgColor: '#dbeafe' },
    { value: 'Marketing', label: 'Marketing / Sales', color: '#ca8a04', bgColor: '#fef9c3' },
    { value: 'Tax', label: 'Taxes (GST, Stamp Duty)', color: '#e11d48', bgColor: '#ffe4e6' },
    { value: 'Maintenance', label: 'Maintenance / Operations', color: '#059669', bgColor: '#d1fae5' },
    { value: 'Other', label: 'Other', color: '#64748b', bgColor: '#f1f5f9' },
];

const DATE_RANGE_OPTIONS = [
    'All Time',
    'Today',
    'This Week',
    'This Month',
    'Last Month',
    'This Quarter',
    'This Year',
];

const SORT_OPTIONS: { key: 'newest' | 'oldest' | 'highest' | 'lowest'; label: string }[] = [
    { key: 'newest', label: 'Newest first' },
    { key: 'oldest', label: 'Oldest first' },
    { key: 'highest', label: 'Highest amount' },
    { key: 'lowest', label: 'Lowest amount' },
];

function getCategoryDetails(type: string) {
    const match = EXPENSE_CATEGORIES.find(c =>
        c.value.toLowerCase() === (type || '').toLowerCase() ||
        c.label.toLowerCase().includes((type || '').toLowerCase())
    );
    return match || {
        value: type || 'Other',
        label: type || 'Other',
        color: '#64748b',
        bgColor: '#f1f5f9',
    };
}

// Derive payee and payment mode from description matching web behavior
function derivePayeeAndMode(desc: string, type: string) {
    const description = desc || '';
    let payee = 'General Vendor';
    let mode = 'Bank transfer';

    if (description.includes('·') || description.includes('-')) {
        const parts = description.split(/[·-]/);
        if (parts.length > 1 && parts[1].trim()) {
            payee = parts[1].trim();
        }
    }
    const lower = description.toLowerCase();
    const typeLower = (type || '').toLowerCase();

    if (lower.includes('card') || lower.includes('meta') || lower.includes('fb')) {
        mode = 'Card';
    } else if (lower.includes('upi') || lower.includes('gpay') || lower.includes('phonepe')) {
        mode = 'UPI';
    } else if (lower.includes('cash')) {
        mode = 'Cash';
    } else if (lower.includes('commission') || typeLower.includes('commission') || typeLower.includes('agent')) {
        payee = 'Agent Commission';
        mode = 'Bank transfer';
    }
    return { payee, mode };
}

function formatDate(dateString: string) {
    if (!dateString) return '';
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return d.toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

function formatCurrency(amount: number) {
    return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;
}

export default function ExpensesScreen() {
  const { canCreate, canEdit, canDelete } = usePermissions();
    const { isDark } = useTheme();
    const theme = getAdminTheme(isDark);
    const { bottomSpacing } = useBottomNavSpacing();

    // Filter & Pagination States
    const [searchInput, setSearchInput] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [isFilterSheetOpen, setFilterSheetOpen] = useState(false);
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [dateRangeType, setDateRangeType] = useState('This Month');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [sortFilter, setSortFilter] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest');
    const [page, setPage] = useState(1);
    const pageSize = 10;

    // Dropdowns
    const [isFilterDropdownOpen, setFilterDropdownOpen] = useState(false);
    const [isDateDropdownOpen, setDateDropdownOpen] = useState(false);
    const [isExportDropdownOpen, setExportDropdownOpen] = useState(false);

    // Dynamic date bounds
    useEffect(() => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

        if (dateRangeType === 'All Time') {
            setFromDate('');
            setToDate('');
        } else if (dateRangeType === 'Today') {
            setFromDate(toIso(now));
            setToDate(toIso(now));
        } else if (dateRangeType === 'This Week') {
            const startOfWeek = new Date(now);
            startOfWeek.setDate(now.getDate() - now.getDay());
            setFromDate(toIso(startOfWeek));
            setToDate(toIso(now));
        } else if (dateRangeType === 'This Month') {
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            setFromDate(toIso(startOfMonth));
            setToDate(toIso(now));
        } else if (dateRangeType === 'Last Month') {
            const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
            setFromDate(toIso(startOfLastMonth));
            setToDate(toIso(endOfLastMonth));
        } else if (dateRangeType === 'This Quarter') {
            const currentQuarter = Math.floor(now.getMonth() / 3);
            const startOfQuarter = new Date(now.getFullYear(), currentQuarter * 3, 1);
            setFromDate(toIso(startOfQuarter));
            setToDate(toIso(now));
        } else if (dateRangeType === 'This Year') {
            const startOfYear = new Date(now.getFullYear(), 0, 1);
            setFromDate(toIso(startOfYear));
            setToDate(toIso(now));
        }
    }, [dateRangeType]);

    // Query expenses
    const {
        data: expensesRes,
        isLoading,
        isRefetching,
        refetch: refetchList,
    } = useExpenses(
        page,
        pageSize,
        selectedCategory === 'All' ? undefined : selectedCategory,
        searchQuery || undefined,
        fromDate || undefined,
        toDate || undefined
    );

    const expenseItems = expensesRes?.data?.items ?? [];
    const summary = expensesRes?.data?.summary;
    const totalPages = expensesRes?.data?.totalPages ?? 1;
    const totalCount = expensesRes?.data?.totalCount ?? 0;

    // Client-side sort if needed
    const sortedExpenseItems = useMemo(() => {
        const items = [...expenseItems];
        if (sortFilter === 'newest') {
            items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        } else if (sortFilter === 'oldest') {
            items.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        } else if (sortFilter === 'highest') {
            items.sort((a, b) => b.amount - a.amount);
        } else if (sortFilter === 'lowest') {
            items.sort((a, b) => a.amount - b.amount);
        }
        return items;
    }, [expenseItems, sortFilter]);

    // Calculate the 4 Web Stat Tiles
    const statsTotalEntries = summary?.totalCount ?? totalCount;
    const statsTotalExpenses = summary?.totalExpenses ?? 0;
    const statsAgentCommissions = useMemo(() => {
        return sortedExpenseItems.filter(e => {
            const t = (e.type || '').toLowerCase();
            const d = (e.description || '').toLowerCase();
            return t.includes('agent') || t.includes('commission') || d.includes('agent') || d.includes('commission');
        }).length;
    }, [sortedExpenseItems]);
    const statsAvgPerEntry = statsTotalEntries > 0 ? (statsTotalExpenses / statsTotalEntries) : 0;

    // Spend by category grouping (for segmented bar & legend)
    const categoryBreakdown = useMemo(() => {
        const groups: Record<string, { amount: number; count: number }> = {};
        sortedExpenseItems.forEach(item => {
            const cat = item.type || 'Other';
            if (!groups[cat]) {
                groups[cat] = { amount: 0, count: 0 };
            }
            groups[cat].amount += item.amount;
            groups[cat].count += 1;
        });

        const list = Object.keys(groups).map(cat => {
            const details = getCategoryDetails(cat);
            const amount = groups[cat].amount;
            const count = groups[cat].count;
            const pct = statsTotalExpenses > 0 ? Math.round((amount / statsTotalExpenses) * 100) : 0;
            return {
                category: cat,
                label: details.label,
                color: details.color,
                amount,
                count,
                pct,
            };
        });
        return list.sort((a, b) => b.amount - a.amount);
    }, [sortedExpenseItems, statsTotalExpenses]);

    // Detail Modal State
    const [selectedExpense, setSelectedExpense] = useState<ExpenseItem | null>(null);
    const [isDetailModalOpen, setDetailModalOpen] = useState(false);

    // Add/Edit Form State
    const [isFormModalOpen, setFormModalOpen] = useState(false);
    const [formMode, setFormMode] = useState<'add' | 'edit'>('add');
    const [formCategory, setFormCategory] = useState('Marketing');
    const [formAmount, setFormAmount] = useState('');
    const [formDate, setFormDate] = useState(() => nowInCrm().date);
    const [formDescription, setFormDescription] = useState('');
    const [isCategoryDropdownOpen, setCategoryDropdownOpen] = useState(false);

    // Mutations
    const recordExpenseMutation = useRecordExpense();
    const updateExpenseMutation = useUpdateExpense(selectedExpense?.expenseId ?? 0);
    const deleteExpenseMutation = useDeleteExpense();

    const handleSearchSubmit = () => {
        setPage(1);
        setSearchQuery(searchInput.trim());
    };

    const resetFilters = () => {
        setSearchInput('');
        setSearchQuery('');
        setSelectedCategory('All');
        setDateRangeType('This Month');
        setSortFilter('newest');
        setPage(1);
        setFilterDropdownOpen(false);
        setDateDropdownOpen(false);
        setExportDropdownOpen(false);
        Toast.show({ type: 'info', text1: 'Filters Reset', text2: 'Filters have been restored to defaults.' });
    };

    const closeAllDropdowns = () => {
        setFilterDropdownOpen(false);
        setDateDropdownOpen(false);
        setExportDropdownOpen(false);
    };

    const handleExportCSV = async () => {
        setExportDropdownOpen(false);
        if (sortedExpenseItems.length === 0) {
            Toast.show({ type: 'info', text1: 'No Data', text2: 'No expenses to export.' });
            return;
        }
        await exportToCSV({
            data: sortedExpenseItems.map(item => {
                const { payee, mode } = derivePayeeAndMode(item.description, item.type);
                return {
                    ...item,
                    payee,
                    mode,
                };
            }),
            fileName: `Expenses_Report_${nowInCrm().date}`,
            columns: [
                { header: 'Expense ID', key: 'expenseId' },
                { header: 'Category', key: 'type' },
                { header: 'Description', key: 'description' },
                { header: 'Amount (INR)', key: 'amount', formatter: (val) => val ?? 0 },
                { header: 'Date', key: 'date', formatter: (val) => (val ? String(val).split('T')[0] : 'N/A') },
                { header: 'Payee', key: 'payee' },
                { header: 'Mode', key: 'mode' },
            ],
        });
    };

    const handleExportExcel = async () => {
        setExportDropdownOpen(false);
        if (sortedExpenseItems.length === 0) {
            Toast.show({ type: 'info', text1: 'No Data', text2: 'No expenses to export.' });
            return;
        }
        await exportToExcel({
            data: sortedExpenseItems.map(item => {
                const { payee, mode } = derivePayeeAndMode(item.description, item.type);
                return {
                    ...item,
                    payee,
                    mode,
                };
            }),
            fileName: `Expenses_Report_${nowInCrm().date}`,
            sheetName: 'Expenses',
            columns: [
                { header: 'Expense ID', key: 'expenseId' },
                { header: 'Category', key: 'type' },
                { header: 'Description', key: 'description' },
                { header: 'Amount (INR)', key: 'amount', formatter: (val) => val ?? 0 },
                { header: 'Date', key: 'date', formatter: (val) => (val ? String(val).split('T')[0] : 'N/A') },
                { header: 'Payee', key: 'payee' },
                { header: 'Mode', key: 'mode' },
            ],
        });
    };

    const handleSaveExpense = () => {
        const amt = parseFloat(formAmount);
        if (isNaN(amt) || amt <= 0) {
            Toast.show({ type: 'error', text1: 'Validation Error', text2: 'Please enter a valid positive amount.' });
            return;
        }
        if (!formDescription.trim()) {
            Toast.show({ type: 'error', text1: 'Validation Error', text2: 'Please enter a description.' });
            return;
        }

        const payload = {
            type: formCategory,
            description: formDescription.trim(),
            amount: amt,
            date: `${formDate}T12:00:00`,
        };

        if (formMode === 'add') {
            recordExpenseMutation.mutate(payload, {
                onSuccess: (res) => {
                    Toast.show({ type: 'success', text1: 'Success', text2: res.message || 'Expense recorded successfully!' });
                    setFormModalOpen(false);
                    resetForm();
                    refetchList();
                },
                onError: (err: any) => {
                    const msg = err.response?.data?.message || err.message || 'Failed to record expense.';
                    Toast.show({ type: 'error', text1: 'Error', text2: msg });
                },
            });
        } else {
            if (!selectedExpense) return;
            updateExpenseMutation.mutate(payload, {
                onSuccess: (res) => {
                    Toast.show({ type: 'success', text1: 'Success', text2: res.message || 'Expense updated successfully!' });
                    setFormModalOpen(false);
                    resetForm();
                    refetchList();
                },
                onError: (err: any) => {
                    const msg = err.response?.data?.message || err.message || 'Failed to update expense.';
                    Toast.show({ type: 'error', text1: 'Error', text2: msg });
                },
            });
        }
    };

    const handleDeleteExpense = (id: number) => {
        Alert.alert(
            'Delete Expense',
            'Are you sure you want to delete this expense record? This action cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => {
                        deleteExpenseMutation.mutate(id, {
                            onSuccess: () => {
                                Toast.show({ type: 'success', text1: 'Deleted', text2: 'Expense record deleted successfully.' });
                                setDetailModalOpen(false);
                                refetchList();
                            },
                            onError: (err: any) => {
                                const msg = err.response?.data?.message || err.message || 'Failed to delete expense.';
                                Toast.show({ type: 'error', text1: 'Error', text2: msg });
                            },
                        });
                    },
                },
            ]
        );
    };

    const openAddForm = () => {
        setFormMode('add');
        setFormCategory('Marketing');
        setFormAmount('');
        setFormDescription('');
        setFormDate(nowInCrm().date);
        setFormModalOpen(true);
    };

    const openEditForm = (item: ExpenseItem) => {
        setSelectedExpense(item);
        setFormMode('edit');
        setFormCategory(item.type || 'Marketing');
        setFormAmount(item.amount.toString());
        setFormDescription(item.description || '');
        setFormDate(item.date ? item.date.split('T')[0] : nowInCrm().date);
        setDetailModalOpen(false);
        setFormModalOpen(true);
    };

    const resetForm = () => {
        setSelectedExpense(null);
        setFormAmount('');
        setFormDescription('');
        setCategoryDropdownOpen(false);
    };

    const activeFilterCount = (selectedCategory !== 'All' ? 1 : 0) + (dateRangeType !== 'This Month' ? 1 : 0) + (sortFilter !== 'newest' ? 1 : 0);

    const isAnyFilterActive =
        selectedCategory !== 'All' ||
        dateRangeType !== 'This Month' ||
        Boolean(searchQuery) ||
        sortFilter !== 'newest';

    return (
        <View style={[styles.container, { backgroundColor: theme.primaryBg }]}>

            {/* Shared list header: back · title · actions · search (tap → full-width search bar) */}
            <ScreenHeader
                title="Expenses"
                actions={[
                    ...(canCreate('Expenses') ? [{ key: 'add', icon: Plus, label: 'New expense', primary: true, onPress: openAddForm }] : []),
                    { key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterSheetOpen(true), active: activeFilterCount > 0, badge: activeFilterCount || undefined },
                ]}
                menu={[
                    { key: 'excel', label: 'Export Excel (.xlsx)', icon: FileSpreadsheet, onPress: handleExportExcel },
                    { key: 'csv', label: 'Export CSV (.csv)', icon: FileText, onPress: handleExportCSV },
                ]}
                search={{
                    value: searchInput,
                    onChangeText: setSearchInput,
                    onSubmit: handleSearchSubmit,
                    onClear: () => { setSearchInput(''); setSearchQuery(''); setPage(1); },
                    placeholder: 'Search description, payee, or category...',
                }}
            />

            {/* All filters in one sheet (header filter icon) */}
            <FilterSheet
                visible={isFilterSheetOpen}
                onClose={() => setFilterSheetOpen(false)}
                canReset={activeFilterCount > 0}
                onReset={() => { resetFilters(); setFilterSheetOpen(false); }}
                sections={[
                    {
                        key: 'category',
                        title: 'Category',
                        options: [{ value: 'All', label: 'All' }, ...EXPENSE_CATEGORIES.map((c) => ({ value: c.value, label: c.value }))],
                        selected: selectedCategory,
                        onSelect: (v) => { setSelectedCategory(v); setPage(1); },
                    },
                    {
                        key: 'date',
                        title: 'Date range',
                        options: DATE_RANGE_OPTIONS.map((d) => ({ value: d, label: d })),
                        selected: dateRangeType,
                        onSelect: (v) => { setDateRangeType(v); setPage(1); },
                    },
                    {
                        key: 'sort',
                        title: 'Sort by',
                        options: SORT_OPTIONS.map((o) => ({ value: o.key, label: o.label })),
                        selected: sortFilter,
                        onSelect: (v) => { setSortFilter(v as typeof sortFilter); setPage(1); },
                    },
                ]}
            />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: bottomSpacing + 28 }}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefetching}
                        onRefresh={() => refetchList()}
                        colors={[theme.brand]}
                        tintColor={theme.brand}
                    />
                }
            >

                {/* 1. HORIZONTAL OVERVIEW / METRIC CARDS (EXPENSES OVERVIEW) */}
                <View style={styles.horizontalCardsWrapper}>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.horizontalCardsScroll}
                    >
                        {/* Card 1: Total Expenses */}
                        <View style={[
                            styles.hStatCard,
                            {
                                backgroundColor: theme.secondaryBg,
                                borderColor: theme.border,
                            }
                        ]}>
                            <View style={styles.hStatCardTop}>
                                <View style={[styles.hStatIconWrap, { backgroundColor: theme.inputBg }]}>
                                    <TrendingDown size={13} color={theme.textSecondary} />
                                </View>
                                <View style={[styles.hBadge, { backgroundColor: theme.inputBg }]}>
                                    <Text style={[styles.hBadgeText, { color: theme.textSecondary }]}>Total</Text>
                                </View>
                            </View>
                            <Text style={[styles.hStatValue, { color: theme.textPrimary }]} numberOfLines={1}>
                                {formatCurrency(statsTotalExpenses)}
                            </Text>
                            <Text style={[styles.hStatLabel, { color: theme.textSecondary }]}>TOTAL EXPENSES</Text>
                        </View>

                        {/* Card 2: Total Entries */}
                        <View style={[
                            styles.hStatCard,
                            {
                                backgroundColor: theme.secondaryBg,
                                borderColor: theme.border,
                            }
                        ]}>
                            <View style={styles.hStatCardTop}>
                                <View style={[styles.hStatIconWrap, { backgroundColor: theme.inputBg }]}>
                                    <Layers size={13} color={theme.textSecondary} />
                                </View>
                                <View style={[styles.hBadge, { backgroundColor: theme.inputBg }]}>
                                    <Text style={[styles.hBadgeText, { color: theme.textSecondary }]}>Logs</Text>
                                </View>
                            </View>
                            <Text style={[styles.hStatValue, { color: theme.textPrimary }]} numberOfLines={1}>
                                {statsTotalEntries}
                            </Text>
                            <Text style={[styles.hStatLabel, { color: theme.textSecondary }]}>TOTAL ENTRIES</Text>
                        </View>

                        {/* Card 3: Agent Commissions */}
                        <View style={[
                            styles.hStatCard,
                            {
                                backgroundColor: theme.secondaryBg,
                                borderColor: theme.border,
                            }
                        ]}>
                            <View style={styles.hStatCardTop}>
                                <View style={[styles.hStatIconWrap, { backgroundColor: theme.inputBg }]}>
                                    <Coins size={13} color={theme.textSecondary} />
                                </View>
                                <View style={[styles.hBadge, { backgroundColor: theme.inputBg }]}>
                                    <Text style={[styles.hBadgeText, { color: theme.textSecondary }]}>Agents</Text>
                                </View>
                            </View>
                            <Text style={[styles.hStatValue, { color: theme.textPrimary }]} numberOfLines={1}>
                                {statsAgentCommissions}
                            </Text>
                            <Text style={[styles.hStatLabel, { color: theme.textSecondary }]}>COMMISSIONS</Text>
                        </View>

                        {/* Card 4: Avg Per Entry */}
                        <View style={[
                            styles.hStatCard,
                            {
                                backgroundColor: theme.secondaryBg,
                                borderColor: theme.border,
                            }
                        ]}>
                            <View style={styles.hStatCardTop}>
                                <View style={[styles.hStatIconWrap, { backgroundColor: theme.inputBg }]}>
                                    <TrendingUp size={13} color={theme.textSecondary} />
                                </View>
                                <View style={[styles.hBadge, { backgroundColor: theme.inputBg }]}>
                                    <Text style={[styles.hBadgeText, { color: theme.textSecondary }]}>Average</Text>
                                </View>
                            </View>
                            <Text style={[styles.hStatValue, { color: theme.textPrimary }]} numberOfLines={1}>
                                {formatCurrency(statsAvgPerEntry)}
                            </Text>
                            <Text style={[styles.hStatLabel, { color: theme.textSecondary }]}>AVG PER ENTRY</Text>
                        </View>
                    </ScrollView>
                </View>

                {/* 4. SPEND BY CATEGORY BREAKDOWN CARD */}
                {categoryBreakdown.length > 0 && (
                    <View style={[styles.breakdownCard, { backgroundColor: theme.secondaryBg, borderColor: theme.border }]}>
                        <View style={styles.breakdownHeader}>
                            <Text style={[styles.breakdownTitle, { color: theme.textPrimary }]}>Spend by category</Text>
                            <Text style={[styles.breakdownTotal, { color: '#e11d48' }]}>{formatCurrency(statsTotalExpenses)}</Text>
                        </View>

                        {/* Multi-segment colored progress bar */}
                        <View style={[styles.progressBarWrap, { backgroundColor: theme.inputBg }]}>
                            {categoryBreakdown.map(item => (
                                <View
                                    key={item.category}
                                    style={{
                                        flex: Math.max(1, item.pct),
                                        backgroundColor: item.color,
                                        height: '100%',
                                    }}
                                />
                            ))}
                        </View>

                        {/* Legend items */}
                        <View style={styles.legendWrap}>
                            {categoryBreakdown.slice(0, 4).map(item => (
                                <View key={item.category} style={styles.legendItem}>
                                    <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                                    <Text style={[styles.legendText, { color: theme.textSecondary }]}>
                                        {item.category}: {item.pct}%
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {/* 5. EXPENSES TRANSACTIONS LIST */}
                <View style={styles.listSection}>
                    <View style={styles.listHeaderRow}>
                        <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                            EXPENSE TRANSACTIONS ({totalCount || sortedExpenseItems.length})
                        </Text>
                        {isAnyFilterActive && (
                            <TouchableOpacity onPress={resetFilters}>
                                <Text style={[styles.clearFilterLink, { color: theme.brand }]}>Reset</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    {isLoading ? (
                        <View style={styles.centerBox}>
                            <ActivityIndicator size="large" color={theme.brand} />
                            <Text style={{ color: theme.textSecondary, marginTop: 10 }}>Loading expenses...</Text>
                        </View>
                    ) : sortedExpenseItems.length === 0 ? (
                        <View style={[styles.emptyBox, { backgroundColor: theme.secondaryBg, borderColor: theme.border }]}>
                            <Layers size={40} color={theme.textMuted} />
                            <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>No Expenses Found</Text>
                            <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                                No expense records match your current search or filters.
                            </Text>
                            <TouchableOpacity onPress={resetFilters} style={[styles.resetFiltersBtn, { backgroundColor: theme.brand }]}>
                                <Text style={styles.resetFiltersText}>Clear Filters</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        sortedExpenseItems.map(item => {
                            const cat = getCategoryDetails(item.type);
                            const { payee, mode } = derivePayeeAndMode(item.description, item.type);

                            return (
                                <TouchableOpacity
                                    key={item.expenseId}
                                    activeOpacity={0.85}
                                    onPress={() => {
                                        closeAllDropdowns();
                                        setSelectedExpense(item);
                                        setDetailModalOpen(true);
                                    }}
                                    style={[
                                        styles.expenseCard,
                                        {
                                            backgroundColor: theme.secondaryBg,
                                            borderColor: theme.border,
                                            borderLeftColor: cat.color,
                                            borderLeftWidth: 4,
                                        }
                                    ]}
                                >
                                    {/* Top Row: Category badge, Date & Amount */}
                                    <View style={styles.cardTopRow}>
                                        <View style={styles.badgeAndDate}>
                                            <View style={[
                                                styles.typeBadge,
                                                { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : `${cat.color}15` }
                                            ]}>
                                                <View style={[styles.typeDot, { backgroundColor: cat.color }]} />
                                                <Text style={[styles.typeText, { color: cat.color }]}>{item.type || 'Other'}</Text>
                                            </View>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                                <Calendar size={12} color={theme.textSecondary} />
                                                <Text style={[styles.cardDate, { color: theme.textSecondary }]}>{formatDate(item.date)}</Text>
                                            </View>
                                        </View>
                                        <Text style={[styles.cardAmount, { color: '#e11d48' }]}>
                                            -{formatCurrency(item.amount)}
                                        </Text>
                                    </View>

                                    {/* Middle: Description & Reference */}
                                    <View style={styles.cardDescBox}>
                                        <Text style={[styles.cardDescription, { color: theme.textPrimary }]}>{item.description}</Text>
                                        <Text style={[styles.cardRef, { color: theme.textMuted }]}>Ref #EXP-{item.expenseId}</Text>
                                    </View>

                                    {/* Bottom: Payee, Mode & Action Buttons */}
                                    <View style={styles.cardMetaRow}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                            <View style={styles.metaItem}>
                                                <UserCheck size={11} color={theme.textSecondary} />
                                                <Text style={[styles.metaText, { color: theme.textSecondary }]} numberOfLines={1}>{payee}</Text>
                                            </View>
                                            <View style={styles.metaItem}>
                                                <CreditCard size={11} color={theme.textSecondary} />
                                                <Text style={[styles.metaText, { color: theme.textSecondary }]} numberOfLines={1}>{mode}</Text>
                                            </View>
                                        </View>

                                        {/* Action Buttons */}
                                        <View style={styles.cardActionsRow}>
                                            {canEdit('Expenses') && (
                                            <TouchableOpacity
                                                onPress={(e) => { e.stopPropagation(); openEditForm(item); }}
                                                style={[styles.actionBtn, { borderColor: theme.border, backgroundColor: theme.inputBg }]}
                                            >
                                                <Edit size={12} color={theme.brand} />
                                                <Text style={[styles.actionBtnText, { color: theme.brand }]}>Edit</Text>
                                            </TouchableOpacity>
                                            )}

                                            {canDelete('Expenses') && (
                                            <TouchableOpacity
                                                onPress={(e) => { e.stopPropagation(); handleDeleteExpense(item.expenseId); }}
                                                style={[styles.actionBtn, styles.deleteActionBtn]}
                                            >
                                                <Trash2 size={12} color="#dc2626" />
                                                <Text style={[styles.actionBtnText, { color: '#dc2626' }]}>Delete</Text>
                                            </TouchableOpacity>
                                            )}
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            );
                        })
                    )}

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                        <View style={[styles.paginationRow, { borderTopColor: theme.border }]}>
                            <TouchableOpacity
                                onPress={() => setPage(p => Math.max(1, p - 1))}
                                disabled={page <= 1}
                                style={[
                                    styles.pageBtn,
                                    { borderColor: theme.border, backgroundColor: theme.secondaryBg },
                                    page <= 1 && { opacity: 0.4 }
                                ]}
                            >
                                <ChevronLeft size={16} color={theme.textPrimary} />
                                <Text style={[styles.pageBtnText, { color: theme.textPrimary }]}>Prev</Text>
                            </TouchableOpacity>

                            <Text style={[styles.pageIndicatorText, { color: theme.textSecondary }]}>
                                Page {page} of {totalPages}
                            </Text>

                            <TouchableOpacity
                                onPress={() => setPage(p => Math.min(totalPages, p + 1))}
                                disabled={page >= totalPages}
                                style={[
                                    styles.pageBtn,
                                    { borderColor: theme.border, backgroundColor: theme.secondaryBg },
                                    page >= totalPages && { opacity: 0.4 }
                                ]}
                            >
                                <Text style={[styles.pageBtnText, { color: theme.textPrimary }]}>Next</Text>
                                <ChevronRight size={16} color={theme.textPrimary} />
                            </TouchableOpacity>
                        </View>
                    )}
                </View>

            </ScrollView>

            {/* EXPENSE DETAILS MODAL */}
            <Modal visible={isDetailModalOpen} transparent animationType="fade">
                <View style={styles.modalBackdrop}>
                    <View style={[styles.detailModalCard, { backgroundColor: theme.secondaryBg, borderColor: theme.border }]}>
                        <View style={styles.detailModalHeader}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <TrendingDown size={18} color="#e11d48" />
                                <Text style={[styles.detailModalTitle, { color: theme.textPrimary }]}>Expense Details</Text>
                            </View>
                            <TouchableOpacity onPress={() => setDetailModalOpen(false)} style={styles.modalCloseCircle}>
                                <X size={16} color={theme.textPrimary} />
                            </TouchableOpacity>
                        </View>

                        {selectedExpense && (
                            <View style={styles.detailModalBody}>
                                <View style={styles.detailRow}>
                                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Category</Text>
                                    <View style={[styles.typeBadge, { backgroundColor: `${getCategoryDetails(selectedExpense.type).color}15` }]}>
                                        <View style={[styles.typeDot, { backgroundColor: getCategoryDetails(selectedExpense.type).color }]} />
                                        <Text style={[styles.typeText, { color: getCategoryDetails(selectedExpense.type).color }]}>{selectedExpense.type}</Text>
                                    </View>
                                </View>

                                <View style={styles.detailRow}>
                                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Description</Text>
                                    <Text style={[styles.detailVal, { color: theme.textPrimary, flex: 1, textAlign: 'right' }]}>
                                        {selectedExpense.description}
                                    </Text>
                                </View>

                                <View style={styles.detailRow}>
                                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Amount</Text>
                                    <Text style={[styles.detailVal, { color: '#e11d48', fontWeight: '800', fontSize: 16 }]}>
                                        {formatCurrency(selectedExpense.amount)}
                                    </Text>
                                </View>

                                <View style={styles.detailRow}>
                                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Date</Text>
                                    <Text style={[styles.detailVal, { color: theme.textPrimary }]}>{formatDate(selectedExpense.date)}</Text>
                                </View>

                                <View style={styles.detailRow}>
                                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Paid To</Text>
                                    <Text style={[styles.detailVal, { color: theme.textPrimary }]}>
                                        {derivePayeeAndMode(selectedExpense.description, selectedExpense.type).payee}
                                    </Text>
                                </View>

                                <View style={styles.detailRow}>
                                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Payment Mode</Text>
                                    <Text style={[styles.detailVal, { color: theme.textPrimary }]}>
                                        {derivePayeeAndMode(selectedExpense.description, selectedExpense.type).mode}
                                    </Text>
                                </View>
                            </View>
                        )}

                        <View style={[styles.detailModalFooter, { borderTopColor: theme.border }]}>
                            <TouchableOpacity
                                onPress={() => setDetailModalOpen(false)}
                                style={[styles.closeDetailBtn, { backgroundColor: theme.brand }]}
                            >
                                <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13 }}>Close</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* ADD / EDIT EXPENSE MODAL */}
            <Modal visible={isFormModalOpen} transparent animationType="fade">
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
                    <View style={[styles.modalContent, { backgroundColor: theme.secondaryBg }]}>
                        {/* Modal Header */}
                        <View style={[styles.formModalHeader, { backgroundColor: theme.brand }]}>
                            <View>
                                <Text style={styles.modalHeaderTitle}>
                                    {formMode === 'add' ? 'Add Expense' : 'Edit Expense'}
                                </Text>
                                <Text style={styles.modalHeaderSub}>Record a new expense entry and cost breakdown</Text>
                            </View>
                            <TouchableOpacity onPress={() => setFormModalOpen(false)} style={styles.modalCloseBtn}>
                                <X size={16} color="#ffffff" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.modalBody}>
                            {/* Category Selector */}
                            <Text style={[styles.formLabel, { color: theme.textPrimary }]}>CATEGORY TYPE *</Text>
                            <TouchableOpacity
                                onPress={() => setCategoryDropdownOpen(!isCategoryDropdownOpen)}
                                style={[styles.formInputBox, { backgroundColor: theme.inputBg, borderColor: theme.border }]}
                            >
                                <Text style={{ fontSize: 13, color: theme.textPrimary }}>{formCategory}</Text>
                                <ChevronDown size={14} color={theme.textSecondary} />
                            </TouchableOpacity>

                            {isCategoryDropdownOpen && (
                                <View style={[styles.formDropdown, { backgroundColor: theme.secondaryBg, borderColor: theme.border }]}>
                                    {EXPENSE_CATEGORIES.map(cat => (
                                        <TouchableOpacity
                                            key={cat.value}
                                            onPress={() => {
                                                setFormCategory(cat.value);
                                                setCategoryDropdownOpen(false);
                                            }}
                                            style={[styles.formDropdownRow, { borderBottomColor: theme.border }]}
                                        >
                                            <View style={[styles.subDot, { backgroundColor: cat.color }]} />
                                            <Text style={{ fontSize: 12, color: theme.textPrimary, fontWeight: formCategory === cat.value ? '700' : '400' }}>
                                                {cat.label}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            )}

                            {/* Description */}
                            <Text style={[styles.formLabel, { color: theme.textPrimary, marginTop: 12 }]}>DESCRIPTION *</Text>
                            <TextInput
                                style={[styles.formInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.textPrimary }]}
                                placeholder="e.g. Facebook lead campaign or Plot registration"
                                placeholderTextColor={theme.textMuted}
                                value={formDescription}
                                onChangeText={setFormDescription}
                            />

                            {/* Amount */}
                            <Text style={[styles.formLabel, { color: theme.textPrimary, marginTop: 12 }]}>AMOUNT (₹) *</Text>
                            <TextInput
                                style={[styles.formInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.textPrimary }]}
                                placeholder="e.g. 25000"
                                placeholderTextColor={theme.textMuted}
                                keyboardType="numeric"
                                value={formAmount}
                                onChangeText={setFormAmount}
                            />

                            {/* Date */}
                            <Text style={[styles.formLabel, { color: theme.textPrimary, marginTop: 12 }]}>DATE *</Text>
                            <DateField label="Expense date" value={formDate} onChange={setFormDate} style={[styles.formInput, { backgroundColor: theme.inputBg, borderColor: theme.border }]} />
                        </ScrollView>

                        {/* Modal Footer */}
                        <View style={[styles.modalFooter, { borderTopColor: theme.border }]}>
                            <TouchableOpacity onPress={() => setFormModalOpen(false)} style={[styles.modalCancelBtn, { borderColor: theme.border }]}>
                                <Text style={{ color: theme.textSecondary, fontWeight: '600' }}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={handleSaveExpense}
                                style={[styles.modalSaveBtn, { backgroundColor: theme.brand }]}
                                disabled={recordExpenseMutation.isPending || updateExpenseMutation.isPending}
                            >
                                {(recordExpenseMutation.isPending || updateExpenseMutation.isPending) ? (
                                    <ActivityIndicator size="small" color="#ffffff" />
                                ) : (
                                    <Text style={{ color: '#ffffff', fontWeight: '700' }}>Save Expense</Text>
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
    container: {
        flex: 1,
    },
    screenHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
    },
    backBtn: {
        padding: 4,
        marginRight: 10,
    },
    screenHeaderTitle: {
        fontSize: 18,
        fontWeight: '700',
    },

    // 1. HORIZONTAL CARDS STYLES
    horizontalCardsWrapper: {
        paddingTop: 8,
        paddingBottom: 4,
    },
    horizontalCardsScroll: {
        paddingHorizontal: 16,
        gap: 8,
    },
    hStatCard: {
        width: 130,
        borderRadius: 10,
        borderWidth: 1,
        paddingVertical: 8,
        paddingHorizontal: 10,
        elevation: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 2,
    },
    hStatCardTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    hStatIconWrap: {
        width: 24,
        height: 24,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    hBadge: {
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 5,
    },
    hBadgeText: {
        fontSize: 9,
        fontWeight: '700',
    },
    hStatValue: {
        fontSize: 14,
        fontWeight: '800',
        marginBottom: 1,
    },
    hStatLabel: {
        fontSize: 9,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.2,
    },

    // 2. SEARCH BAR & PLUS ICON
    searchSection: {
        paddingHorizontal: 16,
        marginTop: 6,
        marginBottom: 8,
    },
    searchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    searchBox: {
        flex: 1,
        height: 42,
        borderRadius: 10,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
    },
    searchInput: {
        flex: 1,
        fontSize: 13,
        marginLeft: 8,
    },
    addBtn: {
        width: 42,
        height: 42,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
    },

    // 3. FILTERS TOOLBAR
    filterSection: {
        paddingHorizontal: 16,
        marginBottom: 10,
    },
    filterBarRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    toolbarBtn: {
        flex: 1,
        height: 36,
        borderRadius: 8,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
        gap: 5,
    },
    toolbarBtnText: {
        fontSize: 12,
        fontWeight: '600',
        maxWidth: 75,
    },
    activeIndicatorDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    resetPillBtn: {
        width: 36,
        height: 36,
        borderRadius: 8,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },

    // SUB DROPDOWN CARD
    subDropdownCard: {
        marginTop: 8,
        borderRadius: 12,
        borderWidth: 1,
        padding: 12,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
    },
    subDropdownHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        paddingBottom: 6,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.06)',
    },
    subDropdownTitle: {
        fontSize: 12,
        fontWeight: '700',
    },
    subDropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 9,
        paddingHorizontal: 8,
        borderRadius: 6,
    },
    subDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    subDropdownText: {
        fontSize: 12,
    },
    subDropdownDivider: {
        borderTopWidth: 1,
        marginVertical: 6,
    },
    subSectionTitle: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.5,
        marginVertical: 4,
        paddingHorizontal: 8,
    },
    exportOptionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 10,
        borderRadius: 8,
        borderWidth: 1,
        marginBottom: 6,
        gap: 10,
    },
    exportOptionIcon: {
        width: 30,
        height: 30,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    exportOptionTitle: {
        fontSize: 12,
        fontWeight: '700',
    },
    exportOptionSub: {
        fontSize: 10,
        marginTop: 1,
    },

    // 4. BREAKDOWN CARD
    breakdownCard: {
        marginHorizontal: 16,
        marginBottom: 10,
        borderRadius: 10,
        borderWidth: 1,
        padding: 12,
    },
    breakdownHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    breakdownTitle: {
        fontSize: 12,
        fontWeight: '700',
    },
    breakdownTotal: {
        fontSize: 12,
        fontWeight: '800',
    },
    progressBarWrap: {
        height: 8,
        borderRadius: 4,
        flexDirection: 'row',
        overflow: 'hidden',
        marginBottom: 8,
    },
    legendWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    legendDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
    },
    legendText: {
        fontSize: 10,
        fontWeight: '600',
    },

    // 5. LIST SECTION
    listSection: {
        paddingHorizontal: 16,
    },
    listHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    sectionHeading: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    clearFilterLink: {
        fontSize: 11,
        fontWeight: '700',
    },
    expenseCard: {
        borderRadius: 12,
        borderWidth: 1,
        padding: 12,
        marginBottom: 8,
    },
    cardTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    badgeAndDate: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    typeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
    },
    typeDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    typeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    cardDate: {
        fontSize: 11,
        fontWeight: '500',
    },
    cardAmount: {
        fontSize: 14,
        fontWeight: '800',
    },
    cardDescBox: {
        marginBottom: 8,
    },
    cardDescription: {
        fontSize: 13,
        fontWeight: '700',
    },
    cardRef: {
        fontSize: 10,
        marginTop: 1,
    },
    cardMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTopWidth: 1,
        borderTopColor: 'rgba(0,0,0,0.05)',
        paddingTop: 8,
    },
    metaItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    metaText: {
        fontSize: 11,
        fontWeight: '500',
    },
    cardActionsRow: {
        flexDirection: 'row',
        gap: 6,
    },
    actionBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 4,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    deleteActionBtn: {
        borderColor: '#fca5a5',
        backgroundColor: '#fef2f2',
    },
    actionBtnText: {
        fontSize: 10,
        fontWeight: '700',
    },
    centerBox: {
        paddingVertical: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyBox: {
        padding: 30,
        borderRadius: 12,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyTitle: {
        fontSize: 14,
        fontWeight: '700',
        marginTop: 8,
    },
    emptySubtitle: {
        fontSize: 12,
        marginTop: 2,
        textAlign: 'center',
    },
    resetFiltersBtn: {
        marginTop: 12,
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 6,
    },
    resetFiltersText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },

    // PAGINATION
    paginationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        marginTop: 6,
        borderTopWidth: 1,
    },
    pageBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        gap: 4,
    },
    pageBtnText: {
        fontSize: 12,
        fontWeight: '600',
    },
    pageIndicatorText: {
        fontSize: 12,
        fontWeight: '600',
    },

    // DETAILS MODAL
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 16,
    },
    detailModalCard: {
        borderRadius: 14,
        borderWidth: 1,
        overflow: 'hidden',
    },
    detailModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    detailModalTitle: {
        fontSize: 15,
        fontWeight: '800',
    },
    modalCloseCircle: {
        padding: 4,
    },
    detailModalBody: {
        paddingHorizontal: 16,
        paddingBottom: 16,
        gap: 12,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 4,
    },
    detailLabel: {
        fontSize: 12,
        fontWeight: '600',
    },
    detailVal: {
        fontSize: 12,
        fontWeight: '700',
    },
    detailModalFooter: {
        padding: 12,
        borderTopWidth: 1,
    },
    closeDetailBtn: {
        borderRadius: 8,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },

    // ADD / EDIT MODAL
    modalContent: {
        borderRadius: 12,
        overflow: 'hidden',
        maxHeight: '90%',
    },
    formModalHeader: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    modalHeaderTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#ffffff',
    },
    modalHeaderSub: {
        fontSize: 11,
        color: 'rgba(255,255,255,0.85)',
        marginTop: 2,
    },
    modalCloseBtn: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalBody: {
        padding: 16,
    },
    formLabel: {
        fontSize: 11,
        fontWeight: '700',
        marginBottom: 4,
    },
    formInputBox: {
        height: 38,
        borderRadius: 6,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 10,
    },
    formInput: {
        height: 38,
        borderRadius: 6,
        borderWidth: 1,
        paddingHorizontal: 10,
        fontSize: 13,
    },
    formDropdown: {
        borderWidth: 1,
        borderRadius: 6,
        marginTop: 4,
        maxHeight: 180,
    },
    formDropdownRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 10,
        gap: 8,
        borderBottomWidth: 1,
    },
    modalFooter: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        padding: 12,
        borderTopWidth: 1,
        gap: 10,
    },
    modalCancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 6,
        borderWidth: 1,
    },
    modalSaveBtn: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
