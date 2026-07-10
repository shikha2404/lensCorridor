import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { History, Phone, Search, X } from 'lucide-react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  fetchOrderPlacements,
  subscribeOrderPlacementUpdates,
  type OrderPlacementRecord,
} from '@/lib/api';
import { Colors, Shadow } from '@/lib/theme';
import { useTabScreenBottomSpace } from '@/lib/tabBar';
import { scaleForTablet } from '@/lib/tabletTypography';
import { useResponsiveMetrics } from '@/lib/responsive';

let latestOrdersSnapshot: OrderPlacementRecord[] = [];
let hasHydratedFullOrdersSnapshot = false;

function getCustomerOrderKey(order: OrderPlacementRecord) {
  const normalizedName = order.customer.name.trim().toLowerCase();
  const normalizedPhone = order.customer.phone.replace(/\D/g, '').slice(-10);
  return `${normalizedName}::${normalizedPhone}`;
}

function dedupeOrdersByCustomer(orders: OrderPlacementRecord[]) {
  const seenKeys = new Set<string>();
  const nextOrders: OrderPlacementRecord[] = [];

  for (const order of orders) {
    const key = getCustomerOrderKey(order);
    if (seenKeys.has(key)) {
      continue;
    }

    seenKeys.add(key);
    nextOrders.push(order);
  }

  return nextOrders;
}

function formatFilterDate(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

function formatFilterDateForInput(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${year}-${month}-${day}`;
}

function getStartOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function getEndOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999).getTime();
}

type DateFilterField = 'single';
type PaymentStatusFilter = 'all' | 'paid' | 'partial';

export default function OrdersScreen() {
  const viewport = useResponsiveMetrics();
  const isTablet = viewport.isTablet;
  const isLandscape = viewport.isLandscape;
  const bottomSafeSpace = useTabScreenBottomSpace(isTablet ? (isLandscape ? 20 : 24) : 16);
  const pageSize = viewport.isTabletLandscape ? 6 : isTablet ? 4 : 6;
  const initialLoadLimit = viewport.isTabletLandscape ? 12 : isTablet ? 8 : 6;
  const headerIconSize = isTablet ? scaleForTablet(14, 18, 20) : 14;
  const searchIconSize = isTablet ? scaleForTablet(14, 18, 20) : 14;
  const [orders, setOrders] = useState<OrderPlacementRecord[]>(latestOrdersSnapshot);
  const [suggestions, setSuggestions] = useState<OrderPlacementRecord[]>([]);
  const [searchValue, setSearchValue] = useState('');
  const [loading, setLoading] = useState(latestOrdersSnapshot.length === 0);
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [activeDateField, setActiveDateField] = useState<DateFilterField | null>(null);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<PaymentStatusFilter>('all');
  const webDateInputRef = useRef<{
    click?: () => void;
    focus?: () => void;
    showPicker?: () => void;
  } | null>(null);

  const loadOrders = useCallback((showLoader: boolean) => {
    let active = true;
    const hasFullSnapshot = hasHydratedFullOrdersSnapshot && latestOrdersSnapshot.length > initialLoadLimit;

    if (showLoader) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError('');

    const primaryRequest = hasFullSnapshot
      ? fetchOrderPlacements()
      : fetchOrderPlacements({ limit: initialLoadLimit });

    primaryRequest
      .then((items) => {
        if (!active) {
          return;
        }

        const uniqueItems = dedupeOrdersByCustomer(items);

        if (hasFullSnapshot) {
          hasHydratedFullOrdersSnapshot = true;
          latestOrdersSnapshot = uniqueItems;
          setOrders(uniqueItems);
          return;
        }

        latestOrdersSnapshot = uniqueItems;
        setOrders(uniqueItems);

        if (items.length < initialLoadLimit) {
          hasHydratedFullOrdersSnapshot = true;
          return;
        }

        fetchOrderPlacements()
          .then((allItems) => {
            if (!active) {
              return;
            }

            const uniqueAllItems = dedupeOrdersByCustomer(allItems);
            hasHydratedFullOrdersSnapshot = true;
            latestOrdersSnapshot = uniqueAllItems;
            setOrders(uniqueAllItems);
          })
          .catch(() => {
            if (active) {
              hasHydratedFullOrdersSnapshot = false;
            }
          });
      })
      .catch(() => {
        if (active) {
          setError('Unable to load order history right now.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [initialLoadLimit]);

  useFocusEffect(
    useCallback(() => {
      const cleanup = loadOrders(orders.length === 0);
      return cleanup;
    }, [loadOrders, orders.length])
  );

  useEffect(() => (
    subscribeOrderPlacementUpdates((updatedOrder) => {
      setOrders((current) => {
        const nextOrders = dedupeOrdersByCustomer([
          updatedOrder,
          ...current.filter((item) => item.id !== updatedOrder.id),
        ]);
        latestOrdersSnapshot = nextOrders;
        return nextOrders;
      });
      setSuggestions((current) => dedupeOrdersByCustomer([
        updatedOrder,
        ...current.filter((item) => item.id !== updatedOrder.id),
      ]).slice(0, 6));
    })
  ), []);

  useEffect(() => {
    const trimmedQuery = searchValue.trim();
    const normalizedPhone = trimmedQuery.replace(/\D/g, '').slice(-10);
    const isPhoneQuery = /^\d+$/.test(trimmedQuery.replace(/\s+/g, '')) && normalizedPhone.length > 0;

    if ((!isPhoneQuery && trimmedQuery.length < 2) || (isPhoneQuery && normalizedPhone.length < 3)) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    if (hasHydratedFullOrdersSnapshot && latestOrdersSnapshot.length > 0) {
      const localSuggestions = dedupeOrdersByCustomer(
        latestOrdersSnapshot.filter((item) => (
          isPhoneQuery
            ? item.customer.phone.replace(/\D/g, '').includes(normalizedPhone)
            : (
              item.customer.name.toLowerCase().includes(trimmedQuery.toLowerCase())
              || item.orderNumber.toLowerCase().includes(trimmedQuery.toLowerCase())
            )
        ))
      ).slice(0, 6);

      setSuggestions(localSuggestions);
      setSearching(false);
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      fetchOrderPlacements({
        search: trimmedQuery,
        phone: isPhoneQuery ? normalizedPhone : undefined,
        limit: 6,
      })
        .then((items) => {
          if (active) {
            setSuggestions(dedupeOrdersByCustomer(items));
          }
        })
        .catch(() => {
          if (active) {
            setSuggestions([]);
          }
        })
        .finally(() => {
          if (active) {
            setSearching(false);
          }
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchValue]);

  const visibleOrders = useMemo(() => {
    const trimmedQuery = searchValue.trim().toLowerCase();
    const normalizedPhone = searchValue.replace(/\D/g, '').slice(-10);
    const isPhoneQuery = /^\d+$/.test(searchValue.trim().replace(/\s+/g, '')) && normalizedPhone.length > 0;
    const suggestionIds = new Set(suggestions.map((suggestion) => suggestion.id));
    const exactStart = selectedDate ? getStartOfDay(selectedDate) : null;
    const exactEnd = selectedDate ? getEndOfDay(selectedDate) : null;

    return orders.filter((item) => {
      const orderTime = new Date(item.createdAt).getTime();

      if (exactStart !== null && exactEnd !== null) {
        if (orderTime < exactStart || orderTime > exactEnd) {
          return false;
        }
      }

      if (paymentStatusFilter === 'paid' && Number(item.billing.remainingAmount ?? 0) > 0) {
        return false;
      }

      if (
        paymentStatusFilter === 'partial'
        && !(
          Number(item.billing.paidAmount ?? 0) > 0
          && Number(item.billing.remainingAmount ?? 0) > 0
        )
      ) {
        return false;
      }

      if ((!isPhoneQuery && trimmedQuery.length < 2) || (isPhoneQuery && normalizedPhone.length < 3)) {
        return true;
      }

      return suggestionIds.has(item.id)
        || (isPhoneQuery
          ? item.customer.phone.replace(/\D/g, '').includes(normalizedPhone)
          : (
            item.customer.name.toLowerCase().includes(trimmedQuery)
            || item.orderNumber.toLowerCase().includes(trimmedQuery)
          ));
    });
  }, [orders, paymentStatusFilter, searchValue, selectedDate, suggestions]);

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [pageSize, paymentStatusFilter, searchValue, selectedDate]);

  const renderedOrders = useMemo(
    () => visibleOrders.slice(0, visibleCount),
    [visibleCount, visibleOrders]
  );

  const dateFilterSummary = useMemo(() => {
    if (selectedDate) {
      return `Filtered for ${selectedDate.toLocaleDateString('en-GB')}`;
    }

    return '';
  }, [selectedDate]);

  const activePickerValue = useMemo(() => {
    if (activeDateField === 'single') {
      return selectedDate ?? new Date();
    }

    return new Date();
  }, [activeDateField, selectedDate]);

  const handleDateChange = useCallback((event: DateTimePickerEvent, nextValue?: Date) => {
    if (!activeDateField) {
      return;
    }

    if (event.type === 'dismissed') {
      setActiveDateField(null);
      return;
    }

    if (!nextValue) {
      return;
    }

    if (activeDateField === 'single') {
      setSelectedDate(nextValue);
    }

    setActiveDateField(null);
  }, [activeDateField]);

  const handleWebDateChange = useCallback((nextValue: string) => {
    if (!nextValue) {
      setSelectedDate(null);
      return;
    }

    const parsed = new Date(`${nextValue}T00:00:00`);
    setSelectedDate(Number.isNaN(parsed.getTime()) ? null : parsed);
  }, []);

  const openWebDatePicker = useCallback(() => {
    const input = webDateInputRef.current;

    if (!input) {
      return;
    }

    if (typeof input.showPicker === 'function') {
      input.showPicker();
      return;
    }

    input.focus?.();
    input.click?.();
  }, []);

  const handleLoadMore = useCallback(() => {
    setVisibleCount((current) => {
      if (current >= visibleOrders.length) {
        return current;
      }

      return Math.min(visibleOrders.length, current + pageSize);
    });
  }, [pageSize, visibleOrders.length]);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
    >
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <History size={headerIconSize} color={Colors.primary} />
          <Text style={styles.headerTitle}>Order History</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.body,
          {
            paddingBottom: bottomSafeSpace,
            maxWidth: viewport.contentMaxWidth,
            alignSelf: 'center',
            width: '100%',
            paddingHorizontal: viewport.horizontalPadding,
          },
        ]}
        onScroll={({ nativeEvent }) => {
          const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
          const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);

          if (distanceFromBottom < 120) {
            handleLoadMore();
          }
        }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        <View style={styles.sectionHeader}>
          {refreshing ? (
            <View style={styles.refreshRow}>
              <ActivityIndicator size="small" color={Colors.primary} style={styles.headerSpinner} />
              <Text style={styles.refreshText}>Refreshing orders</Text>
            </View>
          ) : null}

          <View style={styles.filterPanel}>
            <View style={[styles.controlsRow, isTablet && styles.controlsRowTablet]}>
              <View style={[styles.searchFieldWrap, styles.controlHalf, isTablet && styles.controlHalfTablet, isTablet && styles.searchFieldWrapTablet]}>
                <Text style={styles.filterLabel}>Search</Text>
                <View style={[styles.searchWrap, isTablet && styles.searchWrapTablet]}>
                  <Search size={searchIconSize} color="#BABFCB" />
                  <TextInput
                    value={searchValue}
                    onChangeText={setSearchValue}
                    placeholder="Search by customer name or mobile number"
                    placeholderTextColor="#A0A5B1"
                    keyboardType="default"
                    style={[styles.searchInput, isTablet && styles.searchInputTablet]}
                  />
                  {searchValue.trim().length > 0 ? (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => {
                        setSearchValue('');
                        setSuggestions([]);
                      }}
                      style={styles.inputClearButton}
                    >
                      <X size={isTablet ? 16 : 14} color="#7D8698" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              <View style={[styles.dateFieldWrap, styles.controlHalf, isTablet && styles.controlHalfTablet, isTablet && styles.dateFieldWrapTablet]}>
                <View style={styles.filterLabelRow}>
                  <Text style={styles.filterLabel}>Date</Text>
                  {selectedDate ? (
                    <TouchableOpacity
                      activeOpacity={0.82}
                      onPress={() => {
                        setSelectedDate(null);
                        setActiveDateField(null);
                      }}
                    >
                      <Text style={styles.inlineClearText}>Clear</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                {Platform.OS === 'web' ? (
                  <TouchableOpacity
                    activeOpacity={0.86}
                    style={[styles.filterInputButton, isTablet && styles.filterInputTablet, styles.webDateInputWrap]}
                    onPress={openWebDatePicker}
                  >
                    <Text
                      style={[styles.filterInputText, !selectedDate && styles.filterInputPlaceholder]}
                      pointerEvents="none"
                    >
                      {selectedDate ? formatFilterDate(selectedDate) : 'Select date'}
                    </Text>
                    {createElement('input', {
                      ref: webDateInputRef,
                      type: 'date',
                      value: selectedDate ? formatFilterDateForInput(selectedDate) : '',
                      max: formatFilterDateForInput(new Date()),
                      onChange: (event: { target: { value: string } }) => handleWebDateChange(event.target.value),
                      style: styles.webDateInput as unknown as object,
                    })}
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.86}
                    style={[styles.filterInputButton, isTablet && styles.filterInputTablet]}
                    onPress={() => setActiveDateField('single')}
                  >
                    <Text style={[styles.filterInputText, !selectedDate && styles.filterInputPlaceholder]}>
                      {selectedDate ? formatFilterDate(selectedDate) : 'Select date'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={[styles.statusFieldWrap, styles.controlHalf, isTablet && styles.controlHalfTablet, isTablet && styles.statusFieldWrapTablet]}>
                <Text style={styles.filterLabel}>Payment Status</Text>
                <View style={styles.paymentFilterChipRow}>
                  {([
                    { key: 'all', label: 'All' },
                    { key: 'paid', label: 'Paid' },
                    { key: 'partial', label: 'Partial' },
                  ] as Array<{ key: PaymentStatusFilter; label: string }>).map((item) => (
                    <TouchableOpacity
                      key={item.key}
                      style={[styles.filterChip, styles.paymentFilterChip, paymentStatusFilter === item.key && styles.filterChipActive]}
                      activeOpacity={0.86}
                      onPress={() => setPaymentStatusFilter(item.key)}
                    >
                      <Text style={[styles.filterChipText, paymentStatusFilter === item.key && styles.filterChipTextActive]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

          {(selectedDate) ? (
            <View style={styles.filterMetaRow}>
              <Text style={styles.filterSummaryText}>{dateFilterSummary}</Text>
              <TouchableOpacity
                activeOpacity={0.86}
                onPress={() => {
                  setSelectedDate(null);
                  setActiveDateField(null);
                }}
              >
                <Text style={styles.clearFilterText}>Clear</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          </View>

          {Platform.OS !== 'web' && activeDateField ? (
            <View style={styles.pickerWrap}>
              <DateTimePicker
                value={activePickerValue}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={handleDateChange}
                maximumDate={new Date()}
              />
            </View>
          ) : null}

          {(suggestions.length > 0 || searching) && searchValue.trim().length >= 2 ? (
            <View style={[styles.dropdown, isTablet && styles.dropdownTablet]}>
              {searching ? (
                <Text style={styles.dropdownHint}>Searching...</Text>
              ) : (
                suggestions.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.dropdownItem}
                    activeOpacity={0.86}
                    onPress={() => {
                      setSearchValue(item.customer.name || item.customer.phone);
                      setSuggestions([]);
                    }}
                  >
                    <Text style={styles.dropdownName}>{item.customer.name || 'Customer'}</Text>
                    <Text style={styles.dropdownPhone}>{item.customer.phone}</Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          ) : null}
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {loading && orders.length === 0 ? (
          <View style={styles.centerInline}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : (
          <FlatList
            data={renderedOrders}
            key={isTablet ? 'grid' : 'list'}
            numColumns={isTablet ? 2 : 1}
            scrollEnabled={false}
            columnWrapperStyle={isTablet ? styles.gridRow : undefined}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={(
              <View style={styles.emptyStateCard}>
                <Text style={styles.emptyStateTitle}>No matching orders found</Text>
                <Text style={styles.emptyStateText}>Try another customer name, mobile number, or clear your filters.</Text>
              </View>
            )}
            renderItem={({ item }) => (
              <OrderHistoryCard
                order={item}
                isTablet={isTablet}
              />
            )}
          />
        )}

        {renderedOrders.length < visibleOrders.length ? (
          <View style={styles.loadingMoreWrap}>
            <Text style={styles.loadingMoreText}>Scroll to load more orders</Text>
          </View>
        ) : renderedOrders.length > 0 ? (
          <View style={styles.endOfListWrap}>
            <Text style={styles.endOfListText}>You have reached the end of your order history.</Text>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function OrderHistoryCard({
  order,
  isTablet,
}: {
  order: OrderPlacementRecord;
  isTablet: boolean;
}) {
  const frameImage = order.frame.images.find((item) => item.image)?.image;
  const orderDate = new Date(order.createdAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
  const cardWidth = isTablet ? '49%' : '100%';
  const remainingAmount = Number(order.billing.remainingAmount ?? 0);
  const lensSummary = order.lensSelection.lensCategory || order.lensSelection.powerType || 'Lens';
  const totalPayable = Number(order.billing.totalPayable ?? 0).toLocaleString('en-IN');
  const frameTitle = order.frame.selectedShape?.trim() || 'Lenscorridor frame';

  return (
    <TouchableOpacity
      style={[
        styles.orderCard,
        isTablet && styles.orderCardTablet,
        { width: cardWidth },
      ]}
      activeOpacity={0.9}
      onPress={() => router.push({ pathname: '/order-details', params: { orderId: order.id } })}
    >
      <View style={styles.customerStripRow}>
        <Text style={styles.customerStripText} numberOfLines={1}>
          Customer Name - <Text style={styles.customerStripStrong}>{order.customer.name || 'Customer'}</Text>
        </Text>
        <View style={styles.phoneMetaRow}>
          <Phone size={isTablet ? scaleForTablet(10, 12, 14) : 10} color={Colors.primary} />
          <Text style={[styles.customerPhone, isTablet && styles.customerPhoneTablet]}>{order.customer.phone}</Text>
        </View>
      </View>

      <View style={styles.cardTopRow}>
        <View style={[styles.productImageShell, isTablet && styles.productImageShellTablet]}>
          {frameImage ? (
            <Image source={{ uri: frameImage }} resizeMode="contain" style={styles.productImage} />
          ) : (
            <View style={[styles.imageFallback, isTablet && styles.imageFallbackTablet]} />
          )}
        </View>

        <View style={styles.productBody}>
          <Text style={[styles.productTitle, isTablet && styles.productTitleTablet]}>
            {frameTitle}
          </Text>

          <Text style={[styles.productSub, isTablet && styles.productSubTablet]}>
            Frame + {lensSummary}
          </Text>

          <Text style={[styles.productPrice, isTablet && styles.productPriceTablet]}>
            Rs. {totalPayable}
          </Text>
        </View>
      </View>

      <View style={[styles.footerRow, isTablet && styles.footerRowTablet]}>
        <FooterMeta label="Order ID:" value={order.orderNumber} isTablet={isTablet} />
        <FooterMeta label="Order Date:" value={orderDate} centered isTablet={isTablet} />
        <FooterMeta label="Total Price:" value={`Rs. ${totalPayable}`} right isTablet={isTablet} />
      </View>

      {remainingAmount > 0 ? (
        <View style={styles.pendingPaymentRowCompact}>
          <Text style={styles.pendingPaymentText}>
            Pending payment: Rs. {remainingAmount.toLocaleString('en-IN')}
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

function FooterMeta({
  label,
  value,
  centered,
  right,
  isTablet,
}: {
  label: string;
  value: string;
  centered?: boolean;
  right?: boolean;
  isTablet?: boolean;
}) {
  return (
    <View style={[styles.footerMeta, centered && styles.footerMetaCenter, right && styles.footerMetaRight]}>
      <Text style={[styles.footerLabel, isTablet && styles.footerLabelTablet]}>{label}</Text>
      <Text style={[styles.footerValue, isTablet && styles.footerValueTablet]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F5FA',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F5FA',
  },
  centerInline: {
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    backgroundColor: Colors.white,
    paddingTop: Platform.OS === 'ios' ? 52 : 36,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEDF3',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '500',
    color: '#20242B',
  },
  body: { flexGrow: 1, paddingTop: 14 },
  sectionHeader: {
    position: 'relative',
    zIndex: 2,
    marginBottom: 8,
  },
  refreshRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerSpinner: {
    marginRight: 6,
  },
  refreshText: {
    fontSize: 11.5,
    color: '#667085',
    fontWeight: '600',
  },
  filterPanel: {
    padding: 10,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7ECF3',
    ...Shadow.sm,
  },
  searchWrap: {
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E1E5EE',
    backgroundColor: '#FBFCFE',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    width: '100%',
  },
  searchWrapTablet: {
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 0,
  },
  inputClearButton: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2F5FA',
    marginLeft: 6,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    color: '#1F2430',
    minWidth: 0,
    paddingVertical: 10,
  },
  searchInputTablet: {
    marginLeft: 10,
    paddingVertical: 18,
  },
  controlsRow: {
    width: '100%',
    marginBottom: 8,
  },
  controlsRowTablet: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  controlHalf: {
    width: '100%',
  },
  controlHalfTablet: {
    flex: 1,
  },
  searchFieldWrap: {
    width: '100%',
    marginBottom: 8,
  },
  searchFieldWrapTablet: {
    marginBottom: 0,
  },
  dateFieldWrap: {
    width: '100%',
    marginBottom: 8,
  },
  dateFieldWrapTablet: {
    marginBottom: 0,
    marginLeft: 10,
  },
  statusFieldWrap: {
    width: '100%',
    marginBottom: 8,
  },
  statusFieldWrapTablet: {
    marginBottom: 0,
    marginLeft: 10,
  },
  filterLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  filterGroupLabel: {
    marginBottom: 4,
    fontSize: 11,
    fontWeight: '700',
    color: '#5E6675',
  },
  filterGroupBlock: {
    width: '100%',
  },
  filterGroupBlockTablet: {
    flex: 1,
  },
  paymentFilterRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  paymentFilterColumn: {
    flex: 1,
    minWidth: 0,
  },
  paymentFilterChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  filterChip: {
    minHeight: 30,
    borderRadius: 999,
    paddingHorizontal: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#DCE4EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: '#EAF2FF',
    borderColor: Colors.primary,
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#556070',
  },
  filterChipTextActive: {
    color: Colors.primary,
  },
  paymentFilterChip: {
    flexGrow: 1,
  },
  filterSectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#667085',
  },
  clearFilterText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.primary,
  },
  inlineClearText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.primary,
  },
  filterLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#5E6675',
    marginBottom: 4,
  },
  filterInputButton: {
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E1E5EE',
    backgroundColor: '#FBFCFE',
    paddingHorizontal: 12,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  webDateInputWrap: {
    position: 'relative',
    overflow: 'hidden',
  },
  filterInputTablet: {
    minHeight: 48,
    borderRadius: 12,
    fontSize: 13.5,
    paddingHorizontal: 14,
  },
  filterInputText: {
    fontSize: 12.5,
    color: '#1F2430',
  },
  webDateInput: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
    borderWidth: 0,
    backgroundColor: 'transparent',
    color: 'transparent',
    opacity: 0,
    pointerEvents: 'none',
  },
  filterInputPlaceholder: {
    color: '#A0A5B1',
  },
  pickerWrap: {
    marginTop: 6,
    marginBottom: 8,
    borderRadius: 14,
    backgroundColor: '#F7F9FD',
    overflow: 'hidden',
  },
  filterHintText: {
    marginBottom: 10,
    fontSize: 11.5,
    color: '#7B8190',
    textAlign: 'center',
  },
  filterSummaryText: {
    fontSize: 11.5,
    color: Colors.primary,
    fontWeight: '500',
  },
  dropdown: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E6EAF1',
    marginTop: 8,
    marginBottom: 8,
    ...Shadow.md,
  },
  dropdownTablet: {},
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F3F7',
  },
  dropdownHint: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 12,
    color: '#6E7584',
  },
  dropdownName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#20242B',
  },
  dropdownPhone: {
    marginTop: 2,
    fontSize: 11.5,
    color: '#6E7584',
  },
  errorText: {
    marginBottom: 10,
    fontSize: 12,
    color: Colors.error,
  },
  listContent: {
    paddingTop: 2,
  },
  gridRow: {
    justifyContent: 'space-between',
  },
  orderCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E8EF',
    padding: 0,
    marginBottom: 10,
    ...Shadow.sm,
  },
  orderCardTablet: {
    borderRadius: 16,
    marginBottom: 12,
  },
  customerStripRow: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1F6',
  },
  customerStripText: {
    flex: 1,
    fontSize: 11.5,
    color: '#7B8494',
  },
  customerStripStrong: {
    color: '#20242B',
    fontWeight: '600',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  phoneMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  customerPhone: {
    marginLeft: 4,
    fontSize: 11,
    color: '#20242B',
  },
  customerPhoneTablet: {
    marginLeft: 6,
  },
  productImageShell: {
    width: 116,
    height: 80,
    borderRadius: 10,
    backgroundColor: '#F8FAFD',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  productImageShellTablet: {
    width: 120,
    height: 82,
    borderRadius: 10,
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  imageFallback: {
    width: 64,
    height: 34,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#1C1D21',
  },
  imageFallbackTablet: {
    width: 82,
    height: 42,
    borderRadius: 14,
  },
  productBody: {
    flex: 1,
    marginLeft: 14,
    minWidth: 0,
    justifyContent: 'center',
  },
  productTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#20242B',
  },
  productTitleTablet: {
    fontSize: 13.5,
  },
  productSub: {
    marginTop: 4,
    fontSize: 11,
    color: '#8B92A1',
  },
  productSubTablet: {
    marginTop: 4,
  },
  productPrice: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
  },
  productPriceTablet: {
    fontSize: 16,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: '#EEF1F6',
  },
  footerRowTablet: {
    paddingTop: 10,
  },
  footerMeta: {
    flex: 1,
  },
  footerMetaCenter: {
    alignItems: 'center',
  },
  footerMetaRight: {
    alignItems: 'flex-end',
  },
  footerLabel: {
    fontSize: 10.5,
    color: '#8A91A1',
  },
  footerLabelTablet: {},
  footerValue: {
    marginTop: 3,
    fontSize: 11.5,
    color: '#20242B',
    fontWeight: '500',
  },
  footerValueTablet: {},
  pendingPaymentRowCompact: {
    marginHorizontal: 12,
    marginBottom: 12,
    marginTop: 2,
    borderRadius: 8,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#F5D2A7',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pendingPaymentText: {
    fontSize: 11,
    color: '#B45309',
    fontWeight: '600',
  },
  emptyStateCard: {
    marginTop: 6,
    paddingVertical: 28,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E4EAF2',
    backgroundColor: Colors.white,
    alignItems: 'center',
    ...Shadow.sm,
  },
  emptyStateTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#20242B',
  },
  emptyStateText: {
    marginTop: 6,
    textAlign: 'center',
    color: '#6E7584',
    fontSize: 12.5,
  },
  loadingMoreWrap: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingMoreText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8A91A1',
  },
  endOfListWrap: {
    paddingTop: 6,
    paddingBottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endOfListText: {
    fontSize: 11.5,
    color: '#7A8293',
    fontWeight: '500',
  },
});
