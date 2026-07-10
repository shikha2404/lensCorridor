import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, FileClock, Phone, Search, UserRound, X } from 'lucide-react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useAuth } from '@/context/AuthContext';
import { fetchEyeTests, type EyeTestRecord } from '@/lib/api';
import { getProfile } from '@/lib/localStore';
import { Colors, FontSize, Radius, Shadow, Spacing } from '@/lib/theme';
import { useResponsiveMetrics } from '@/lib/responsive';

type HistoryItem = {
  id: string;
  customerName: string;
  mobileNumber: string;
  email: string;
  address: string;
  samePowerBothEyes: boolean;
  hasCylindricalPower: boolean;
  spherical: {
    right: string;
    left: string;
  };
  cylindrical: {
    right: string;
    left: string;
  };
  axis: {
    right: string;
    left: string;
  };
  addition: {
    right: string;
    left: string;
  };
  pupillaryDistance: string;
  createdAt: string;
  normalizedName: string;
  normalizedPhone: string;
};

let latestEyeTestHistorySnapshot: HistoryItem[] = [];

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

export default function EyeTestHistoryScreen() {
  const { user } = useAuth();
  const viewport = useResponsiveMetrics();
  const isTablet = viewport.isTablet;
  const pageSize = isTablet ? 6 : 4;
  const { mobileNumber: routeMobileNumber } = useLocalSearchParams<{ mobileNumber?: string }>();
  const profilePhone = user ? getProfile(user.id)?.phone || '' : '';
  const initialMobileNumber = String(routeMobileNumber || profilePhone || '').replace(/\D/g, '').slice(-10);
  const [searchValue, setSearchValue] = useState(initialMobileNumber);
  const [records, setRecords] = useState<HistoryItem[]>(latestEyeTestHistorySnapshot);
  const [loading, setLoading] = useState(latestEyeTestHistorySnapshot.length === 0);
  const [error, setError] = useState('');
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [activeDateField, setActiveDateField] = useState<DateFilterField | null>(null);
  const webDateInputRef = useRef<{
    click?: () => void;
    focus?: () => void;
    showPicker?: () => void;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (latestEyeTestHistorySnapshot.length === 0) {
      setLoading(true);
    }
    setError('');

    fetchEyeTests()
      .then((items) => {
        if (!active) {
          return;
        }

        const nextRecords = items.map(mapEyeTestRecord).filter(isValidHistoryItem);
        latestEyeTestHistorySnapshot = nextRecords;
        setRecords(nextRecords);
      })
      .catch(() => {
        if (!active) {
          return;
        }

        setRecords([]);
        setError('Unable to load eye test history right now.');
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredRecords = useMemo(() => {
    const trimmedQuery = searchValue.trim();
    const normalizedQuery = trimmedQuery.toLowerCase();
    const normalizedPhoneQuery = searchValue.replace(/\D/g, '').slice(-10);
    const isPhoneSearch = normalizedPhoneQuery.length > 0 && /^[\d\s()+-]+$/.test(trimmedQuery);
    const exactStart = selectedDate ? getStartOfDay(selectedDate) : null;
    const exactEnd = selectedDate ? getEndOfDay(selectedDate) : null;

    return records.filter((item) => {
      const itemTime = new Date(item.createdAt).getTime();

      if (exactStart !== null && exactEnd !== null) {
        if (itemTime < exactStart || itemTime > exactEnd) {
          return false;
        }
      }

      if (!normalizedQuery) {
        return true;
      }

      if (isPhoneSearch) {
        return item.normalizedPhone === normalizedPhoneQuery;
      }

      return item.normalizedName.includes(normalizedQuery);
    });
  }, [records, searchValue, selectedDate]);

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [pageSize, searchValue, selectedDate]);

  const renderedRecords = useMemo(
    () => filteredRecords.slice(0, visibleCount),
    [filteredRecords, visibleCount]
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
      if (current >= filteredRecords.length) {
        return current;
      }

      return Math.min(filteredRecords.length, current + pageSize);
    });
  }, [filteredRecords.length, pageSize]);

  const handleSendWhatsapp = async (item: HistoryItem) => {
    const encodedMessage = encodeURIComponent(buildWhatsappMessage(item));
    const whatsappAppUrl = item.normalizedPhone
      ? `whatsapp://send?phone=${item.normalizedPhone}&text=${encodedMessage}`
      : `whatsapp://send?text=${encodedMessage}`;
    const whatsappWebUrl = item.normalizedPhone
      ? `https://wa.me/${item.normalizedPhone}?text=${encodedMessage}`
      : `https://wa.me/?text=${encodedMessage}`;

    if (Platform.OS === 'web') {
      try {
        if (globalThis.open) {
          globalThis.open(whatsappWebUrl, '_blank', 'noopener,noreferrer');
          return;
        }
      } catch {}

      Alert.alert('WhatsApp unavailable', 'We could not open WhatsApp on this device.');
      return;
    }

    try {
      const canOpenWhatsapp = await Linking.canOpenURL(whatsappAppUrl);
      if (!canOpenWhatsapp) {
        Alert.alert('WhatsApp not installed', 'Please install WhatsApp to send this eye test history.');
        return;
      }

      await Linking.openURL(whatsappAppUrl);
    } catch {
      Alert.alert('WhatsApp unavailable', 'We could not open WhatsApp on this device.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 16 : 0}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.86}>
          <ArrowLeft size={18} color={Colors.text} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Eye Test History</Text>
          <Text style={styles.headerSubtitle}>View saved eye powers by customer name or mobile.</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.body,
          {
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
        <View style={styles.searchCard}>
          <View style={styles.searchTopRow}>
            <View style={styles.searchLabelRow}>
              <Search size={16} color={Colors.primary} />
              <Text style={styles.searchLabel}>Search Customer</Text>
            </View>
            <View style={styles.searchMetaBadge}>
              <Text style={styles.searchMetaText}>
                {filteredRecords.length} match{filteredRecords.length === 1 ? '' : 'es'}
              </Text>
            </View>
          </View>
         
          <View style={[styles.controlsRow, isTablet && styles.controlsRowTablet]}>
            <View style={[styles.controlBlock, styles.searchControlBlock]}>
              <Text style={styles.filterLabel}>Search</Text>
              <View style={styles.searchInputWrap}>
                <TextInput
                  value={searchValue}
                  onChangeText={setSearchValue}
                  placeholder="Search by name or mobile number"
                  placeholderTextColor={Colors.gray400}
                  style={styles.searchInput}
                  keyboardType="default"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="off"
                  textContentType="none"
                />
                {searchValue ? (
                  <TouchableOpacity
                    activeOpacity={0.86}
                    style={styles.searchClearButton}
                    onPress={() => setSearchValue('')}
                  >
                    <X size={14} color={Colors.gray500} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            <View style={[styles.controlBlock, styles.dateControlBlock]}>
              <Text style={styles.filterLabel}>Date</Text>
              {Platform.OS === 'web' ? (
                <TouchableOpacity
                  activeOpacity={0.86}
                  style={[styles.filterInputButton, styles.webDateInputWrap]}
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
                  style={styles.filterInputButton}
                  onPress={() => setActiveDateField('single')}
                >
                  <Text style={[styles.filterInputText, !selectedDate && styles.filterInputPlaceholder]}>
                    {selectedDate ? formatFilterDate(selectedDate) : 'Select date'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {selectedDate ? (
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
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={styles.stateText}>Loading eye test history...</Text>
          </View>
        ) : null}

        {!loading && error ? (
          <View style={styles.stateCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {!loading && !error && filteredRecords.length === 0 ? (
          <View style={styles.stateCard}>
            <FileClock size={28} color={Colors.gray400} />
            <Text style={styles.stateTitle}>No eye test history found</Text>
            <Text style={styles.stateText}>Try another name or mobile number, or save a new eye test first.</Text>
          </View>
        ) : null}

        {!loading && !error && filteredRecords.length > 0 ? (
          <View style={[styles.listWrap, isTablet && styles.listWrapTablet]}>
            {renderedRecords.map((item) => (
              <View key={item.id} style={[styles.historyCard, isTablet && styles.historyCardTablet]}>
                <View style={styles.historyTopRow}>
                  <View style={styles.historyIdentity}>
                    <View style={styles.historyIconBubble}>
                      <UserRound size={16} color={Colors.primary} />
                    </View>
                    <View style={styles.historyIdentityText}>
                      <Text style={styles.historyName}>{item.customerName || 'Customer'}</Text>
                      <View style={styles.historyMetaRow}>
                        <Phone size={12} color={Colors.gray500} />
                        <Text style={styles.historyMetaText}>{item.mobileNumber}</Text>
                      </View>
                    </View>
                  </View>
                  <View style={styles.historyDateBadge}>
                    <Text style={styles.historyDate}>{item.createdAt}</Text>
                  </View>
                </View>

                <View style={styles.recordMetaRow}>
                  <View style={styles.recordMetaChip}>
                    <Text style={styles.recordMetaChipText}>{item.samePowerBothEyes ? 'Same power' : 'Dual eye values'}</Text>
                  </View>
                  {item.hasCylindricalPower ? (
                    <View style={styles.recordMetaChip}>
                      <Text style={styles.recordMetaChipText}>Cylindrical</Text>
                    </View>
                  ) : null}
                  {(item.addition.right || item.addition.left) ? (
                    <View style={styles.recordMetaChip}>
                      <Text style={styles.recordMetaChipText}>ADD included</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.powerCardGrid}>
                  <PowerMetricCard
                    label="SPH"
                    rightValue={item.spherical.right}
                    leftValue={item.samePowerBothEyes ? item.spherical.right : item.spherical.left}
                  />
                  <PowerMetricCard
                    label="CYL"
                    rightValue={item.cylindrical.right}
                    leftValue={item.samePowerBothEyes ? item.cylindrical.right : item.cylindrical.left}
                  />
                  <PowerMetricCard
                    label="AXIS"
                    rightValue={item.axis.right}
                    leftValue={item.samePowerBothEyes ? item.axis.right : item.axis.left}
                  />
                  {(item.addition.right || item.addition.left) ? (
                    <PowerMetricCard
                      label="ADD"
                      rightValue={item.addition.right}
                      leftValue={item.samePowerBothEyes ? item.addition.right : item.addition.left}
                    />
                  ) : null}
                  {item.pupillaryDistance ? (
                    <PowerMetricCard
                      label="PD"
                      singleValue={item.pupillaryDistance}
                    />
                  ) : null}
                </View>

                <View style={styles.historyBottomRow}>
                  {item.address || item.email ? (
                    <View style={styles.contactPanel}>
                      {item.address ? (
                        <Text style={styles.historyFooter}><Text style={styles.historyFooterLabel}>Address:</Text> {item.address}</Text>
                      ) : null}
                      {item.email ? (
                        <Text style={styles.historyFooter}><Text style={styles.historyFooterLabel}>Email:</Text> {item.email}</Text>
                      ) : null}
                    </View>
                  ) : <View style={styles.historyBottomSpacer} />}

                  <TouchableOpacity
                    style={styles.whatsappButton}
                    activeOpacity={0.88}
                    onPress={() => handleSendWhatsapp(item)}
                  >
                    <Text style={styles.whatsappButtonText}>Send on WhatsApp</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            {renderedRecords.length < filteredRecords.length ? (
              <View style={styles.loadingMoreWrap}>
                <Text style={styles.loadingMoreText}>Scroll to load more eye test history</Text>
              </View>
            ) : renderedRecords.length > 0 ? (
              <View style={styles.endOfListWrap}>
                <Text style={styles.endOfListText}>You have reached the end of eye test history.</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function PowerMetricCard({
  label,
  rightValue,
  leftValue,
  singleValue,
}: {
  label: string;
  rightValue?: string;
  leftValue?: string;
  singleValue?: string;
}) {
  return (
    <View style={styles.powerMetricCard}>
      <Text style={styles.powerMetricLabel}>{label}</Text>
      {singleValue ? (
        <Text style={styles.powerMetricSingle}>{singleValue}</Text>
      ) : (
        <>
          <Text style={styles.powerMetricValue}>R {rightValue || '-'}</Text>
          <Text style={styles.powerMetricValue}>L {leftValue || '-'}</Text>
        </>
      )}
    </View>
  );
}

function mapEyeTestRecord(item: EyeTestRecord): HistoryItem {
  return {
    id: item._id,
    customerName: item.name || 'Customer',
    mobileNumber: item.mobileNumber || '',
    email: item.email || '',
    address: item.address || '',
    samePowerBothEyes: Boolean(item.samePowerBothEyes),
    hasCylindricalPower: Boolean(item.hasCylindricalPower),
    spherical: {
      right: formatEyePowerValue(item.spherical?.right),
      left: formatEyePowerValue(item.spherical?.left),
    },
    cylindrical: {
      right: formatEyePowerValue(item.cylindrical?.right),
      left: formatEyePowerValue(item.cylindrical?.left),
    },
    axis: {
      right: formatAxisValue(item.axis?.right),
      left: formatAxisValue(item.axis?.left),
    },
    addition: {
      right: formatEyePowerValue(item.addition?.right),
      left: formatEyePowerValue(item.addition?.left),
    },
    pupillaryDistance: formatNumericValue(item.pupillaryDistance),
    createdAt: new Date(item.createdAt).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    normalizedName: String(item.name || '').trim().toLowerCase(),
    normalizedPhone: String(item.mobileNumber || '').replace(/\D/g, '').slice(-10),
  };
}

function isValidHistoryItem(item: HistoryItem) {
  return Boolean(
    item.normalizedPhone
    && (
      item.spherical.right
      || item.spherical.left
      || item.cylindrical.right
      || item.cylindrical.left
      || item.axis.right
      || item.axis.left
      || item.addition.right
      || item.addition.left
      || item.pupillaryDistance
    )
  );
}

function formatEyePowerValue(value: number | null | undefined) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '';
  }

  if (value > 0) {
    return `+${value.toFixed(2)}`;
  }

  return value.toFixed(2);
}

function formatAxisValue(value: number | null | undefined) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '';
  }

  return String(Math.trunc(value));
}

function formatNumericValue(value: number | null | undefined) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '';
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function buildWhatsappMessage(item: HistoryItem) {
  return [
    `Eye Test Details`,
    `Customer: ${item.customerName || 'Customer'}`,
    `Mobile: ${item.mobileNumber || '-'}`,
    `Date: ${item.createdAt}`,
    `SPH: R ${item.spherical.right || '-'} | L ${item.samePowerBothEyes ? item.spherical.right || '-' : item.spherical.left || '-'}`,
    `CYL: R ${item.cylindrical.right || '-'} | L ${item.samePowerBothEyes ? item.cylindrical.right || '-' : item.cylindrical.left || '-'}`,
    `AXIS: R ${item.axis.right || '-'} | L ${item.samePowerBothEyes ? item.axis.right || '-' : item.axis.left || '-'}`,
    (item.addition.right || item.addition.left)
      ? `ADD: R ${item.addition.right || '-'} | L ${item.samePowerBothEyes ? item.addition.right || '-' : item.addition.left || '-'}`
      : '',
    item.pupillaryDistance ? `PD: ${item.pupillaryDistance}` : '',
    item.address ? `Address: ${item.address}` : '',
    item.email ? `Email: ${item.email}` : '',
  ].filter(Boolean).join('\n');
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6FA',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    paddingTop: Platform.OS === 'ios' ? 50 : 34,
    paddingBottom: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.gray100,
    marginRight: Spacing.sm,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  headerSubtitle: {
    marginTop: 1,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  body: {
    paddingTop: 12,
    paddingBottom: 18,
  },
  searchCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E7ECF3',
    ...Shadow.sm,
  },
  searchTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  controlsRow: {
    gap: 8,
  },
  controlsRowTablet: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  controlBlock: {
    gap: 5,
    flex: 1,
  },
  searchControlBlock: {
    flex: 1,
  },
  dateControlBlock: {
    flex: 1,
  },
  searchLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  searchLabel: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.text,
  },
  searchMetaText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.primary,
  },
  searchMetaBadge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: '#F4F8FF',
    borderWidth: 1,
    borderColor: '#DCE8FF',
  },
  searchHelperText: {
    marginTop: 3,
    marginBottom: 2,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  filterLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5B6574',
  },
  searchInputWrap: {
    borderWidth: 1,
    borderColor: '#DCE4EF',
    borderRadius: 14,
    backgroundColor: '#F8FAFD',
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterInputButton: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: '#DCE4EF',
    borderRadius: 14,
    backgroundColor: '#F8FAFD',
    paddingHorizontal: Spacing.sm,
    justifyContent: 'center',
  },
  filterInputText: {
    fontSize: 13.5,
    color: Colors.text,
  },
  filterInputPlaceholder: {
    color: Colors.gray400,
  },
  searchInput: {
    fontSize: 13.5,
    color: Colors.text,
    flex: 1,
    paddingRight: 8,
  },
  searchClearButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterMetaRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  filterSummaryText: {
    flex: 1,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  clearFilterText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.primary,
  },
  pickerWrap: {
    marginTop: 8,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: Colors.white,
  },
  webDateInputWrap: {
    position: 'relative',
  },
  webDateInput: {
    position: 'absolute',
    inset: 0,
    opacity: 0,
    width: '100%',
    height: '100%',
    cursor: 'pointer',
  },
  stateCard: {
    marginTop: 10,
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E7ECF3',
    ...Shadow.sm,
  },
  stateTitle: {
    marginTop: Spacing.sm,
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.text,
  },
  stateText: {
    marginTop: Spacing.xs,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  errorText: {
    fontSize: FontSize.sm,
    color: Colors.error,
    textAlign: 'center',
  },
  listWrap: {
    marginTop: 10,
    gap: 8,
  },
  listWrapTablet: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  historyCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E7ECF3',
    ...Shadow.sm,
  },
  historyCardTablet: {
    width: '49%',
  },
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  historyIdentity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  historyIconBubble: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryLight,
    marginRight: Spacing.sm,
  },
  historyIdentityText: {
    flex: 1,
  },
  historyName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  historyMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  historyMetaText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  historyDate: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.gray500,
  },
  historyDateBadge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: '#F5F7FB',
    borderWidth: 1,
    borderColor: '#E8EDF5',
  },
  recordMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  recordMetaChip: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: '#F7F9FC',
    borderWidth: 1,
    borderColor: '#E8EDF5',
  },
  recordMetaChipText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#506074',
  },
  powerCardGrid: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  powerMetricCard: {
    minWidth: '31%',
    flexGrow: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5EBF3',
    backgroundColor: '#FBFCFE',
  },
  powerMetricLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  powerMetricValue: {
    fontSize: 12,
    color: '#425466',
    fontWeight: '600',
  },
  powerMetricSingle: {
    fontSize: 12.5,
    color: Colors.text,
    fontWeight: '700',
  },
  historyBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 8,
  },
  historyBottomSpacer: {
    flex: 1,
  },
  contactPanel: {
    flex: 1,
    gap: 4,
  },
  historyFooter: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  historyFooterLabel: {
    fontWeight: '700',
    color: Colors.text,
  },
  whatsappButton: {
    minHeight: 34,
    borderRadius: 10,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    minWidth: 138,
  },
  whatsappButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.white,
  },
  loadingMoreWrap: {
    paddingTop: 4,
    paddingBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingMoreText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  endOfListWrap: {
    width: '100%',
    paddingTop: 2,
    paddingBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endOfListText: {
    fontSize: 11.5,
    color: Colors.gray500,
    fontWeight: '500',
  },
});
