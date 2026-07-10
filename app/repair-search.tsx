import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, FileSearch, Phone, Search, Wrench, X } from 'lucide-react-native';
import { useRepair } from '@/context/RepairContext';
import {
  cancelRepairRequest,
  fetchOrderPlacements,
  fetchRepairRequests,
  type OrderPlacementRecord,
  type RepairRecord,
} from '@/lib/api';
import { Colors, Shadow } from '@/lib/theme';
import { useResponsiveMetrics } from '@/lib/responsive';

let latestRepairOrdersSnapshot: OrderPlacementRecord[] = [];
let hasHydratedFullRepairOrdersSnapshot = false;
let latestRepairRequestsSnapshot: RepairRecord[] = [];

function sortRepairRequestsByNewest(items: RepairRecord[]) {
  return [...items].sort((left, right) => (
    new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  ));
}

export default function RepairSearchScreen() {
  const viewport = useResponsiveMetrics();
  const isTablet = viewport.isTablet;
  const initialLoadLimit = viewport.isTablet ? 20 : 12;
  const pageSize = isTablet ? 6 : 5;
  const { selectedOrder, setSelectedOrder, reset } = useRepair();
  const [query, setQuery] = useState('');
  const [orders, setOrders] = useState<OrderPlacementRecord[]>(latestRepairOrdersSnapshot);
  const [loading, setLoading] = useState(latestRepairOrdersSnapshot.length === 0);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [repairRequests, setRepairRequests] = useState<RepairRecord[]>(latestRepairRequestsSnapshot);
  const [repairRequestsLoading, setRepairRequestsLoading] = useState(latestRepairRequestsSnapshot.length === 0);
  const [repairRequestsError, setRepairRequestsError] = useState('');
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const headerDate = useMemo(() => new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }), []);

  useEffect(() => {
    reset();
    setError('');

    if (latestRepairOrdersSnapshot.length === 0) {
      setLoading(true);
    }

    fetchOrderPlacements({ limit: initialLoadLimit })
      .then((items) => {
        latestRepairOrdersSnapshot = items;
        setOrders(items);

        if (items.length < initialLoadLimit || hasHydratedFullRepairOrdersSnapshot) {
          hasHydratedFullRepairOrdersSnapshot = true;
          return;
        }

        fetchOrderPlacements({ limit: 20 })
          .then((fullItems) => {
            latestRepairOrdersSnapshot = fullItems;
            hasHydratedFullRepairOrdersSnapshot = true;
            setOrders(fullItems);
          })
          .catch(() => {
            hasHydratedFullRepairOrdersSnapshot = false;
          });
      })
      .catch(() => setError('Unable to load orders right now.'))
      .finally(() => setLoading(false));
  }, [initialLoadLimit, reset]);

  useEffect(() => {
    let active = true;

    if (latestRepairRequestsSnapshot.length === 0) {
      setRepairRequestsLoading(true);
    }

    fetchRepairRequests()
      .then((items) => {
        if (!active) {
          return;
        }

        const nextRequests = sortRepairRequestsByNewest(items).slice(0, 8);
        latestRepairRequestsSnapshot = nextRequests;
        setRepairRequests(nextRequests);
        setRepairRequestsError('');
      })
      .catch(() => {
        if (active) {
          setRepairRequests([]);
          setRepairRequestsError('Unable to load repair requests right now.');
        }
      })
      .finally(() => {
        if (active) {
          setRepairRequestsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const trimmedQuery = query.trim();
    const normalizedPhone = trimmedQuery.replace(/\D/g, '').slice(-10);
    const isPhoneQuery = /^\d+$/.test(trimmedQuery.replace(/\s+/g, '')) && normalizedPhone.length > 0;

    if (!trimmedQuery) {
      setOrders(latestRepairOrdersSnapshot);
      setError('');
      setSearching(false);
      return;
    }

    if (latestRepairOrdersSnapshot.length > 0) {
      const localMatches = latestRepairOrdersSnapshot.filter((order) => (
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

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [pageSize, query]);

  const renderedOrders = useMemo(
    () => visibleOrders.slice(0, visibleCount),
    [visibleCount, visibleOrders]
  );

  const handleLoadMore = useCallback(() => {
    setVisibleCount((current) => {
      if (current >= visibleOrders.length) {
        return current;
      }

      return Math.min(visibleOrders.length, current + pageSize);
    });
  }, [pageSize, visibleOrders.length]);

  const handleStartRepair = () => {
    if (!selectedOrder) {
      return;
    }

    router.push('/repair-request');
  };

  const handleCancelRepairRequest = async (request: RepairRecord) => {
    if (request.status === 'Cancelled' || request.status === 'Delivered') {
      return;
    }

    try {
      const updatedRequest = await cancelRepairRequest(request.id);
      setRepairRequests((current) => {
        const nextRequests = current.map((item) => (
          item.id === updatedRequest.id ? updatedRequest : item
        ));
        latestRepairRequestsSnapshot = nextRequests;
        return nextRequests;
      });
      Alert.alert('Repair request cancelled', `${updatedRequest.referenceNumber} has been cancelled.`);
    } catch (error) {
      Alert.alert(
        'Cancel failed',
        error instanceof Error ? error.message : 'Unable to cancel repair request right now.'
      );
    }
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
        <Text style={styles.headerTitle}>Repair Desk</Text>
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
            <Text style={styles.helperText}>Find the original order before creating a repair ticket.</Text>

            <View style={styles.searchBox}>
              <Search size={16} color="#9CA3AF" />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Enter mobile, invoice no, or order ID"
                placeholderTextColor="#A3A7B3"
                style={styles.searchInput}
              />
              {query.trim().length > 0 ? (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setQuery('')}
                  style={styles.inputClearButton}
                >
                  <X size={14} color="#7D8698" />
                </TouchableOpacity>
              ) : null}
            </View>

            {searching ? <Text style={styles.searchingText}>Searching orders...</Text> : null}
            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <ScrollView
              style={styles.resultsScroll}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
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

                return (
                  <TouchableOpacity
                    key={order.id}
                    style={[styles.orderCard, active && styles.orderCardActive]}
                    activeOpacity={0.9}
                    onPress={() => setSelectedOrder(order)}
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
                        <View style={styles.metaPhoneRow}>
                          <Phone size={11} color={Colors.primary} />
                          <Text style={styles.metaPhoneText}>{order.customer.phone}</Text>
                        </View>
                        <Text style={styles.metaLine}>Invoice: {order.orderNumber}</Text>
                        <Text style={styles.metaLine}>Order ID: {order.id}</Text>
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
              <Wrench size={16} color={Colors.primary} />
              <Text style={styles.panelTitle}>Selected Order</Text>
            </View>

            {selectedOrder ? (
              <>
                <View style={styles.selectedCard}>
                  <Text style={styles.selectedName}>{selectedOrder.customer.name || 'Customer'}</Text>
                  <Text style={styles.selectedMeta}>Mobile: {selectedOrder.customer.phone}</Text>
                  <Text style={styles.selectedMeta}>Invoice: {selectedOrder.orderNumber}</Text>
                  <Text style={styles.selectedMeta}>Order Date: {selectedOrder.invoiceDate || new Date(selectedOrder.createdAt).toLocaleDateString('en-GB')}</Text>
                  <Text style={styles.selectedMeta}>
                    Product: Frame + {selectedOrder.lensSelection.lensCategory || selectedOrder.lensSelection.powerType || 'Lens'}
                  </Text>
                  <Text style={styles.selectedAmount}>Order Value: Rs. {selectedOrder.billing.totalPayable}</Text>
                </View>

                <Text style={styles.choiceLabel}>Create a repair ticket linked to this order.</Text>
                <TouchableOpacity
                  style={styles.actionButton}
                  activeOpacity={0.88}
                  onPress={handleStartRepair}
                >
                  <Text style={styles.actionButtonText}>Start Repair</Text>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.placeholderCard}>
                <Text style={styles.placeholderTitle}>Select an order to continue</Text>
                <Text style={styles.placeholderText}>
                  Order details and repair actions will appear here.
                </Text>
              </View>
            )}

            <View style={styles.recentRequestsSection}>
              <View style={styles.recentRequestsHeader}>
                <Text style={styles.recentRequestsTitle}>Recent Repair Requests</Text>
                <Text style={styles.recentRequestsCount}>
                  {repairRequests.length} ticket{repairRequests.length === 1 ? '' : 's'}
                </Text>
              </View>

              {repairRequestsLoading ? (
                <Text style={styles.recentRequestsHint}>Loading repair tickets...</Text>
              ) : repairRequestsError ? (
                <Text style={styles.errorText}>{repairRequestsError}</Text>
              ) : repairRequests.length ? (
                <View style={styles.recentRequestsList}>
                  {repairRequests.map((request) => (
                    <View key={request.id} style={styles.repairTicketCard}>
                      <View style={styles.repairTicketTopRow}>
                        <Text style={styles.repairTicketRef}>{request.referenceNumber || request.id.slice(-8).toUpperCase()}</Text>
                        <Text style={styles.repairTicketStatus}>{request.status}</Text>
                      </View>
                      <Text style={styles.repairTicketCustomer}>{request.customerName || 'Customer'}</Text>
                      <Text style={styles.repairTicketMeta}>
                        {request.customerPhone} | {request.originalOrderNumber || '-'}
                      </Text>
                      <Text style={styles.repairTicketMeta}>
                        {request.issueType || 'Repair ticket'} | Est. Rs. {request.estimatedAmount.toLocaleString('en-IN')}
                      </Text>
                      <Text style={styles.repairTicketMeta}>
                        {request.expectedDeliveryDate
                          ? `ETA ${new Date(request.expectedDeliveryDate).toLocaleDateString('en-GB')}`
                          : 'Expected date not added'}
                      </Text>
                      {request.status !== 'Cancelled' && request.status !== 'Delivered' ? (
                        <TouchableOpacity
                          style={styles.cancelRepairButton}
                          activeOpacity={0.88}
                          onPress={() => handleCancelRepairRequest(request)}
                        >
                          <Text style={styles.cancelRepairButtonText}>Cancel Request</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.recentRequestsHint}>Repair requests created from the app will appear here.</Text>
              )}
            </View>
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
  inputClearButton: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2F5FA',
    marginLeft: 6,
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
  orderDate: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'right',
  },
  metaPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 4,
  },
  metaPhoneText: {
    marginLeft: 4,
    fontSize: 11.5,
    color: '#374151',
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
  selectedCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DCE7F7',
    backgroundColor: '#F8FBFF',
    padding: 14,
    marginTop: 8,
  },
  selectedName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2430',
    marginBottom: 6,
  },
  selectedMeta: {
    fontSize: 12,
    color: '#5B6475',
    marginTop: 2,
  },
  selectedAmount: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  choiceLabel: {
    marginTop: 14,
    marginBottom: 12,
    fontSize: 12.5,
    color: '#374151',
  },
  actionButton: {
    minHeight: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
  },
  actionButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  placeholderCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#D8E0EE',
    padding: 18,
    marginTop: 8,
    backgroundColor: '#FBFCFF',
  },
  placeholderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2430',
  },
  placeholderText: {
    marginTop: 6,
    fontSize: 12.5,
    color: '#6B7280',
    lineHeight: 18,
  },
  recentRequestsSection: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#E8EBF3',
  },
  recentRequestsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  recentRequestsTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2430',
  },
  recentRequestsCount: {
    fontSize: 11.5,
    color: '#6B7280',
  },
  recentRequestsHint: {
    fontSize: 12.5,
    color: '#6B7280',
  },
  recentRequestsList: {
    gap: 10,
  },
  repairTicketCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E6EAF2',
    backgroundColor: '#FBFCFF',
    padding: 12,
  },
  repairTicketTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 10,
  },
  repairTicketRef: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1F2430',
  },
  repairTicketStatus: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.primary,
  },
  repairTicketCustomer: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1F2430',
    marginBottom: 4,
  },
  repairTicketMeta: {
    fontSize: 11.5,
    color: '#6B7280',
    marginTop: 2,
  },
  cancelRepairButton: {
    marginTop: 10,
    minHeight: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F5C2C7',
    backgroundColor: '#FFF4F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelRepairButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#C24141',
  },
});
