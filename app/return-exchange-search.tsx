import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, FileSearch, Phone, RefreshCcw, Search } from 'lucide-react-native';
import { useOrderFlow } from '@/context/OrderFlowContext';
import { useReturnExchange } from '@/context/ReturnExchangeContext';
import { fetchOrderPlacements, type OrderPlacementRecord } from '@/lib/api';
import { buildDraftFromOrder } from '@/lib/orderFlow';
import { Colors, Shadow } from '@/lib/theme';
import { useResponsiveMetrics } from '@/lib/responsive';

let latestReturnExchangeOrdersSnapshot: OrderPlacementRecord[] = [];
let hasHydratedFullReturnExchangeOrdersSnapshot = false;

function getPaymentStatusLabel(order: OrderPlacementRecord) {
  const remainingAmount = Number(order.billing.remainingAmount ?? 0);
  const paidAmount = Number(order.billing.paidAmount ?? 0);

  if (remainingAmount <= 0) {
    return 'Paid';
  }

  if (paidAmount > 0) {
    return 'Partial';
  }

  return 'Pending';
}

export default function ReturnExchangeSearchScreen() {
  const { width } = useWindowDimensions();
  const viewport = useResponsiveMetrics();
  const { draft, updateDraft } = useOrderFlow();
  const {
    selectedOrder,
    setSelectedOrder,
    setTransactionType,
    reset,
  } = useReturnExchange();
  const isTablet = viewport.isTablet;
  const initialLoadLimit = viewport.isTablet ? 20 : 12;
  const pageSize = viewport.isTabletLandscape ? 6 : isTablet ? 5 : 8;
  const [query, setQuery] = useState('');
  const [orders, setOrders] = useState<OrderPlacementRecord[]>(latestReturnExchangeOrdersSnapshot);
  const [loading, setLoading] = useState(latestReturnExchangeOrdersSnapshot.length === 0);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [resultsViewportHeight, setResultsViewportHeight] = useState(0);
  const [resultsContentHeight, setResultsContentHeight] = useState(0);
  const headerDate = useMemo(() => new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }), []);

  useEffect(() => {
    reset();
    setError('');

    if (latestReturnExchangeOrdersSnapshot.length === 0) {
      setLoading(true);
    }

    fetchOrderPlacements({ limit: initialLoadLimit })
      .then((items) => {
        latestReturnExchangeOrdersSnapshot = items;
        setOrders(items);

        if (items.length < initialLoadLimit || hasHydratedFullReturnExchangeOrdersSnapshot) {
          hasHydratedFullReturnExchangeOrdersSnapshot = true;
          return;
        }

        fetchOrderPlacements()
          .then((fullItems) => {
            latestReturnExchangeOrdersSnapshot = fullItems;
            hasHydratedFullReturnExchangeOrdersSnapshot = true;
            setOrders(fullItems);
          })
          .catch(() => {
            hasHydratedFullReturnExchangeOrdersSnapshot = false;
          });
      })
      .catch(() => setError('Unable to load orders right now.'))
      .finally(() => setLoading(false));
  }, [initialLoadLimit, reset]);

  useEffect(() => {
    const trimmedQuery = query.trim();
    const normalizedPhone = trimmedQuery.replace(/\D/g, '').slice(-10);
    const isPhoneQuery = /^\d+$/.test(trimmedQuery.replace(/\s+/g, '')) && normalizedPhone.length > 0;

    if (!trimmedQuery) {
      setOrders(latestReturnExchangeOrdersSnapshot);
      setError('');
      setSearching(false);
      return;
    }

    if (latestReturnExchangeOrdersSnapshot.length > 0) {
      const localMatches = latestReturnExchangeOrdersSnapshot.filter((order) => (
        isPhoneQuery
          ? order.customer.phone.replace(/\D/g, '').includes(normalizedPhone)
          : (
            order.customer.name.toLowerCase().includes(trimmedQuery.toLowerCase())
            || order.customer.phone.replace(/\D/g, '').includes(normalizedPhone)
            || order.orderNumber.toLowerCase().includes(trimmedQuery.toLowerCase())
            || order.id.toLowerCase().includes(trimmedQuery.toLowerCase())
          )
      ));

      if (localMatches.length > 0) {
        setOrders(localMatches);
      }
    }

    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);

      fetchOrderPlacements({
        search: isPhoneQuery ? undefined : trimmedQuery,
        phone: isPhoneQuery && normalizedPhone.length >= 3 ? normalizedPhone : undefined,
        orderNumber: isPhoneQuery ? undefined : trimmedQuery,
        limit: 20,
      })
        .then((items) => {
          if (active) {
            setError('');
            setOrders(items);
          }
        })
        .catch(() => {
          if (active) {
            setError('Unable to search orders right now.');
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
  }, [query]);

  const visibleOrders = useMemo(() => {
    const trimmedQuery = query.trim().toLowerCase();
    if (!trimmedQuery) {
      return orders;
    }

    const numeric = trimmedQuery.replace(/\D/g, '');

    return orders.filter((order) => (
      order.customer.name.toLowerCase().includes(trimmedQuery)
      || order.customer.phone.replace(/\D/g, '').includes(numeric)
      || order.orderNumber.toLowerCase().includes(trimmedQuery)
      || order.id.toLowerCase().includes(trimmedQuery)
    ));
  }, [orders, query]);

  const renderedOrders = useMemo(
    () => visibleOrders.slice(0, visibleCount),
    [visibleCount, visibleOrders]
  );

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [pageSize, query]);

  const handleLoadMore = useCallback(() => {
    setVisibleCount((current) => {
      if (current >= visibleOrders.length) {
        return current;
      }

      return Math.min(visibleOrders.length, current + pageSize);
    });
  }, [pageSize, visibleOrders.length]);

  useEffect(() => {
    if (
      resultsViewportHeight > 0
      && resultsContentHeight > 0
      && resultsContentHeight <= resultsViewportHeight + 24
      && renderedOrders.length < visibleOrders.length
    ) {
      handleLoadMore();
    }
  }, [
    handleLoadMore,
    renderedOrders.length,
    resultsContentHeight,
    resultsViewportHeight,
    visibleOrders.length,
  ]);

  const handleSelectOrder = (order: OrderPlacementRecord) => {
    setSelectedOrder(order);
    const nextDraft = buildDraftFromOrder(order, draft);
    updateDraft({
      ...nextDraft,
      store: draft.store,
      salesperson: draft.salesperson,
    });
  };

  const handleStart = (type: 'return' | 'exchange') => {
    if (!selectedOrder) {
      return;
    }

    setTransactionType(type);
    router.push(type === 'return' ? '/return-exchange-return' : '/return-exchange-exchange');
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity style={[styles.backButton, isTablet && styles.backButtonTablet]} onPress={() => router.back()} activeOpacity={0.86}>
          <ArrowLeft size={isTablet ? 24 : 20} color="#1C1D21" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Return & Exchange</Text>
        <Text style={styles.headerDate}>{headerDate}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.bodyScrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        <View
          style={[
            styles.body,
            isTablet && styles.bodyTablet,
            {
              maxWidth: viewport.contentMaxWidth,
              paddingHorizontal: viewport.horizontalPadding,
            },
          ]}
        >
          <View style={[styles.panel, styles.searchPanel, isTablet && styles.searchPanelTablet]}>
            <View style={styles.panelHeader}>
              <FileSearch size={16} color={Colors.primary} />
              <Text style={styles.panelTitle}>Search Existing Orders</Text>
            </View>
            <Text style={styles.helperText}>Find by mobile number, invoice number, or order ID.</Text>

            <View style={styles.searchBox}>
              <Search size={16} color="#9CA3AF" />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Enter mobile, invoice no, or order ID"
                placeholderTextColor="#A3A7B3"
                style={styles.searchInput}
              />
            </View>

            {searching ? <Text style={styles.searchingText}>Searching orders...</Text> : null}
            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <ScrollView
              style={styles.resultsScroll}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
              onLayout={({ nativeEvent }) => {
                setResultsViewportHeight(nativeEvent.layout.height);
              }}
              onContentSizeChange={(_, height) => {
                setResultsContentHeight(height);
              }}
              onScroll={({ nativeEvent }) => {
                const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
                const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);

                if (distanceFromBottom < 120) {
                  handleLoadMore();
                }
              }}
              scrollEventThrottle={16}
            >
              {visibleOrders.length ? renderedOrders.map((order) => {
                const frameImage = order.frame.images.find((item) => item.image)?.image;
                const active = selectedOrder?.id === order.id;
                const orderDate = order.invoiceDate || new Date(order.createdAt).toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                });
                const paymentStatus = getPaymentStatusLabel(order);

                return (
                  <TouchableOpacity
                    key={order.id}
                    style={[styles.orderCard, active && styles.orderCardActive]}
                    activeOpacity={0.9}
                    onPress={() => handleSelectOrder(order)}
                  >
                    <View style={styles.orderCardTop}>
                      <View style={styles.orderImageWrap}>
                        {frameImage ? (
                          <Image source={{ uri: frameImage }} resizeMode="contain" style={styles.orderImage} />
                        ) : (
                          <View style={styles.imageFallback} />
                        )}
                      </View>

                      <View style={styles.orderBody}>
                        <View style={styles.orderBodyHeader}>
                          <Text style={styles.orderCustomer}>{order.customer.name || 'Customer'}</Text>
                          <Text style={styles.orderDate}>{orderDate}</Text>
                        </View>
                        <View style={styles.orderDetailsRow}>
                          <View style={styles.orderDetailsLeft}>
                            <Text style={styles.metaLine}>Invoice: {order.orderNumber}</Text>
                            <Text style={styles.metaLine}>Order ID: {order.id}</Text>
                          </View>
                          <View style={styles.orderDetailsRight}>
                            <View style={[
                              styles.paymentStatusBadge,
                              paymentStatus === 'Paid' && styles.paymentStatusBadgePaid,
                              paymentStatus === 'Partial' && styles.paymentStatusBadgePartial,
                            ]}>
                              <Text style={[
                                styles.paymentStatusBadgeText,
                                paymentStatus === 'Paid' && styles.paymentStatusBadgeTextPaid,
                                paymentStatus === 'Partial' && styles.paymentStatusBadgeTextPartial,
                              ]}>
                                {paymentStatus}
                              </Text>
                            </View>
                            <View style={styles.metaPhoneRow}>
                              <Phone size={11} color={Colors.primary} />
                              <Text style={styles.metaPhoneText}>{order.customer.phone}</Text>
                            </View>
                          </View>
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }) : (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>No matching orders found</Text>
                  <Text style={styles.emptyText}>Try a mobile number, invoice number, or order ID.</Text>
                </View>
              )}
            </ScrollView>

            {renderedOrders.length < visibleOrders.length ? (
              <View style={styles.loadingMoreWrap}>
                <Text style={styles.loadingMoreText}>Scroll to load more orders</Text>
              </View>
            ) : renderedOrders.length > 0 ? (
              <View style={styles.endOfListWrap}>
                <Text style={styles.endOfListText}>You have reached the end of available orders.</Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.panel, styles.detailPanel, isTablet && styles.detailPanelTablet]}>
            <View style={styles.panelHeader}>
              <RefreshCcw size={16} color={Colors.primary} />
              <Text style={styles.panelTitle}>Selected Order</Text>
            </View>

            {selectedOrder ? (
              <>
                <View style={styles.selectedCard}>
                  <View style={styles.selectedHeaderRow}>
                    <Text style={styles.selectedName}>{selectedOrder.customer.name || 'Customer'}</Text>
                    <Text style={styles.selectedOrderDate}>
                      {selectedOrder.invoiceDate || new Date(selectedOrder.createdAt).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </Text>
                  </View>
                  <View style={styles.selectedTopMetaRow}>
                    <View style={styles.selectedMetaLeft}>
                      <Text style={styles.selectedMeta}>Invoice: {selectedOrder.orderNumber}</Text>
                      <Text style={styles.selectedMeta}>Order ID: {selectedOrder.id}</Text>
                    </View>
                    <View style={styles.selectedMetaRight}>
                      <View style={[
                        styles.paymentStatusBadge,
                        getPaymentStatusLabel(selectedOrder) === 'Paid' && styles.paymentStatusBadgePaid,
                        getPaymentStatusLabel(selectedOrder) === 'Partial' && styles.paymentStatusBadgePartial,
                      ]}>
                        <Text style={[
                          styles.paymentStatusBadgeText,
                          getPaymentStatusLabel(selectedOrder) === 'Paid' && styles.paymentStatusBadgeTextPaid,
                          getPaymentStatusLabel(selectedOrder) === 'Partial' && styles.paymentStatusBadgeTextPartial,
                        ]}>
                          {getPaymentStatusLabel(selectedOrder)}
                        </Text>
                      </View>
                      <View style={styles.selectedPhoneRow}>
                        <Phone size={11} color={Colors.primary} />
                        <Text style={styles.selectedPhoneText}>{selectedOrder.customer.phone}</Text>
                      </View>
                    </View>
                  </View>
                  <Text style={styles.selectedMeta}>
                    Product: Frame + {selectedOrder.lensSelection.lensCategory || selectedOrder.lensSelection.powerType || 'Lens'}
                  </Text>
                  <Text style={styles.selectedAmount}>Order Value: Rs. {selectedOrder.billing.totalPayable}</Text>
                </View>

                <Text style={styles.choiceLabel}>Choose the next action</Text>
                <TouchableOpacity
                  style={[styles.actionButton, styles.returnButton]}
                  activeOpacity={0.88}
                  onPress={() => handleStart('return')}
                >
                  <Text style={styles.actionButtonText}>Start Return</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, styles.exchangeButton]}
                  activeOpacity={0.88}
                  onPress={() => handleStart('exchange')}
                >
                  <Text style={[styles.actionButtonText, styles.exchangeButtonText]}>Start Exchange</Text>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.placeholderCard}>
                <Text style={styles.placeholderTitle}>Select an order to continue</Text>
                <Text style={styles.placeholderText}>
                  Order details and Return / Exchange actions will appear here.
                </Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F4F6FB',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F6FB',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EBF3',
    paddingTop: Platform.OS === 'ios' ? 52 : 36,
    paddingBottom: 14,
    paddingHorizontal: 16,
  },
  backButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  backButtonTablet: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F5F7FB',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2430',
    flex: 1,
  },
  headerDate: {
    fontSize: 13,
    fontWeight: '500',
    color: '#6B7280',
    textAlign: 'right',
    marginLeft: 12,
  },
  body: {
    padding: 16,
    gap: 16,
    width: '100%',
    alignSelf: 'center',
  },
  bodyScrollContent: {
    flexGrow: 1,
    paddingBottom: 28,
  },
  bodyTablet: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  panel: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EBF3',
    padding: 16,
    ...Shadow.sm,
  },
  searchPanel: {
    flex: 1,
  },
  searchPanelTablet: {
    flex: 1.25,
  },
  detailPanel: {
    minHeight: 280,
  },
  detailPanelTablet: {
    flex: 0.85,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  panelTitle: {
    marginLeft: 8,
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2430',
  },
  helperText: {
    fontSize: 12.5,
    color: '#6B7280',
    marginBottom: 14,
  },
  searchBox: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: '#F7F8FC',
    borderWidth: 1,
    borderColor: '#E5E7EF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    marginLeft: 8,
    fontSize: 13,
    color: '#1F2430',
  },
  searchingText: {
    marginTop: 10,
    fontSize: 12,
    color: '#6B7280',
  },
  errorText: {
    marginTop: 10,
    fontSize: 12,
    color: Colors.error,
  },
  resultsScroll: {
    marginTop: 14,
    maxHeight: 560,
  },
  orderCard: {
    borderWidth: 1,
    borderColor: '#E6EAF2',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  orderCardActive: {
    borderColor: '#F2A14A',
    backgroundColor: '#FFFDF9',
  },
  orderCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  orderImageWrap: {
    width: 92,
    height: 60,
    borderRadius: 10,
    backgroundColor: '#F6F8FC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 12,
  },
  orderImage: {
    width: '100%',
    height: '100%',
  },
  imageFallback: {
    width: 56,
    height: 28,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#1C1D21',
  },
  orderBody: {
    flex: 1,
  },
  orderBodyHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  orderCustomer: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2430',
    flex: 1,
    paddingRight: 8,
  },
  orderMetaRight: {
    alignItems: 'flex-end',
    gap: 6,
    minWidth: 104,
  },
  orderDate: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'right',
  },
  orderDetailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  orderDetailsLeft: {
    flex: 1,
    paddingRight: 10,
  },
  orderDetailsRight: {
    alignItems: 'flex-end',
    gap: 6,
    minWidth: 112,
  },
  paymentStatusBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#F5D2A7',
  },
  paymentStatusBadgePaid: {
    backgroundColor: '#ECFDF3',
    borderColor: '#B7E4C7',
  },
  paymentStatusBadgePartial: {
    backgroundColor: '#FFF7ED',
    borderColor: '#F5D2A7',
  },
  paymentStatusBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B45309',
  },
  paymentStatusBadgeTextPaid: {
    color: '#17803D',
  },
  paymentStatusBadgeTextPartial: {
    color: '#B45309',
  },
  metaPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  metaPhoneText: {
    marginLeft: 4,
    fontSize: 11.5,
    color: '#374151',
    textAlign: 'right',
  },
  metaLine: {
    fontSize: 11.5,
    color: '#6B7280',
    marginTop: 2,
  },
  emptyState: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E6EAF2',
    backgroundColor: '#FAFBFF',
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2430',
  },
  emptyText: {
    marginTop: 6,
    fontSize: 12.5,
    color: '#6B7280',
    textAlign: 'center',
  },
  selectedCard: {
    marginTop: 10,
    borderRadius: 14,
    backgroundColor: '#F7FAFF',
    borderWidth: 1,
    borderColor: '#DCE9FF',
    padding: 14,
  },
  selectedName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2430',
    flex: 1,
    marginRight: 10,
  },
  selectedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 6,
  },
  selectedOrderDate: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'right',
  },
  selectedTopMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 4,
  },
  selectedMetaLeft: {
    flex: 1,
    paddingRight: 10,
  },
  selectedMetaRight: {
    alignItems: 'flex-end',
    gap: 6,
    minWidth: 112,
  },
  selectedPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  selectedPhoneText: {
    marginLeft: 4,
    fontSize: 12.5,
    color: '#475569',
  },
  selectedMeta: {
    fontSize: 12.5,
    color: '#475569',
    marginTop: 4,
  },
  selectedAmount: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
  },
  choiceLabel: {
    marginTop: 18,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: '600',
    color: '#1F2430',
  },
  actionButton: {
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  returnButton: {
    backgroundColor: Colors.primary,
  },
  exchangeButton: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#F5C48B',
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  exchangeButtonText: {
    color: '#B45309',
  },
  placeholderCard: {
    flex: 1,
    minHeight: 240,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6EAF2',
    backgroundColor: '#FAFBFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  placeholderTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2430',
  },
  placeholderText: {
    marginTop: 8,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#6B7280',
    textAlign: 'center',
  },
  loadingMoreWrap: {
    paddingTop: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingMoreText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8A91A1',
  },
  endOfListWrap: {
    paddingTop: 4,
    paddingBottom: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endOfListText: {
    fontSize: 11.5,
    color: '#7A8293',
    fontWeight: '500',
  },
});
