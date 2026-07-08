import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Bell, Package, RotateCcw, Wrench } from 'lucide-react-native';
import { Colors, Shadow } from '@/lib/theme';
import { useResponsiveMetrics } from '@/lib/responsive';
import { useTabScreenBottomSpace } from '@/lib/tabBar';
import { scaleForTablet } from '@/lib/tabletTypography';
import { fetchNotifications, type AppNotificationRecord } from '@/lib/api';
import { useOrderFlow } from '@/context/OrderFlowContext';

type NotificationVisual = {
  icon: typeof Bell;
  tone: string;
  accent: string;
};

function getNotificationVisual(kind: AppNotificationRecord['kind']): NotificationVisual {
  switch (kind) {
    case 'repair':
      return { icon: Wrench, tone: '#FFF3E8', accent: '#D97706' };
    case 'exchange':
      return { icon: RotateCcw, tone: '#EEF2FF', accent: '#4F46E5' };
    case 'return':
      return { icon: Package, tone: '#EAF4FF', accent: '#1C71D8' };
    default:
      return { icon: Bell, tone: '#ECFDF3', accent: '#0F9F6E' };
  }
}

function formatNotificationTime(value?: string) {
  if (!value) {
    return 'Just now';
  }

  const date = new Date(value);
  const timestamp = date.getTime();

  if (Number.isNaN(timestamp)) {
    return 'Just now';
  }

  const diffMs = Date.now() - timestamp;
  const diffMinutes = Math.max(0, Math.floor(diffMs / (1000 * 60)));

  if (diffMinutes < 1) {
    return 'Just now';
  }

  if (diffMinutes < 60) {
    return `${diffMinutes} min ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
  }

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function NotificationScreen() {
  const viewport = useResponsiveMetrics();
  const isTablet = viewport.isTablet;
  const bottomSafeSpace = useTabScreenBottomSpace(isTablet ? 32 : 20);
  const { draft } = useOrderFlow();
  const [notifications, setNotifications] = useState<AppNotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const storeId = draft.store?.id;

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const items = await fetchNotifications({
        storeId,
        limit: 30,
      });
      setNotifications(items);
    } catch (loadError) {
      setNotifications([]);
      setError(loadError instanceof Error ? loadError.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  useFocusEffect(
    useCallback(() => {
      loadNotifications();
    }, [loadNotifications])
  );

  const subtitle = useMemo(() => (
    storeId
      ? 'Latest updates for the selected store from returns and repairs.'
      : 'Latest updates from returns and repairs.'
  ), [storeId]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]}>Notifications</Text>
        <Text style={[styles.headerSubtext, isTablet && styles.headerSubtextTablet]}>
          {subtitle}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom: bottomSafeSpace,
            maxWidth: viewport.contentMaxWidth,
            alignSelf: 'center',
            width: '100%',
            paddingHorizontal: viewport.horizontalPadding,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.sectionHeader, isTablet && styles.sectionHeaderTablet]}>
          <View style={styles.sectionLabelWrap}>
            <Bell size={isTablet ? scaleForTablet(16, 18, 20) : 16} color={Colors.primary} />
            <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>Recent Activity</Text>
          </View>
          <Text style={[styles.sectionCount, isTablet && styles.sectionCountTablet]}>
            {notifications.length} notifications
          </Text>
        </View>

        {loading ? (
          <View style={styles.emptyState}>
            <ActivityIndicator color={Colors.primary} size="small" />
            <Text style={styles.emptyStateTitle}>Loading notifications...</Text>
          </View>
        ) : null}

        {!loading && error ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateTitle}>{error}</Text>
          </View>
        ) : null}

        {!loading && !error && notifications.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateTitle}>No notifications yet</Text>
            <Text style={styles.emptyStateBody}>Admin updates for returns and repairs will appear here.</Text>
          </View>
        ) : null}

        {!loading && !error ? (
          <View style={styles.list}>
            {notifications.map((item) => {
              const visual = getNotificationVisual(item.kind);
              const Icon = visual.icon;

              return (
                <View
                  key={item.id}
                  style={[
                    styles.card,
                    isTablet && styles.cardTablet,
                    item.unread && styles.cardUnread,
                  ]}
                >
                  <View style={[styles.iconWrap, { backgroundColor: visual.tone }]}>
                    <Icon size={isTablet ? scaleForTablet(18, 20, 22) : 18} color={visual.accent} />
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.cardTopRow}>
                      <Text style={[styles.cardTitle, isTablet && styles.cardTitleTablet]}>{item.title}</Text>
                      <Text style={[styles.cardTime, isTablet && styles.cardTimeTablet]}>{formatNotificationTime(item.createdAt)}</Text>
                    </View>

                    <Text style={[styles.cardMessage, isTablet && styles.cardMessageTablet]}>
                      {item.body}
                    </Text>

                    {item.store?.name ? (
                      <Text style={[styles.cardMeta, isTablet && styles.cardMetaTablet]}>
                        {item.store.name}{item.referenceNumber ? ` • ${item.referenceNumber}` : ''}
                      </Text>
                    ) : null}

                    {item.unread ? <View style={styles.unreadDot} /> : null}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F4F5FA',
  },
  header: {
    backgroundColor: Colors.white,
    paddingTop: 36,
    paddingBottom: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEDF3',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#20242B',
  },
  headerTitleTablet: {
    fontSize: scaleForTablet(18, 21, 22),
  },
  headerSubtext: {
    marginTop: 4,
    fontSize: 12.5,
    color: '#737A89',
  },
  headerSubtextTablet: {
    fontSize: scaleForTablet(13, 14, 15),
  },
  content: {
    flexGrow: 1,
    paddingTop: 16,
  },
  sectionHeader: {
    marginBottom: 14,
  },
  sectionHeaderTablet: {
    marginBottom: 18,
  },
  sectionLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionTitle: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '600',
    color: '#252A33',
  },
  sectionTitleTablet: {
    fontSize: scaleForTablet(15, 17, 18),
  },
  sectionCount: {
    marginTop: 4,
    fontSize: 11.5,
    color: '#7C8392',
  },
  sectionCountTablet: {
    fontSize: scaleForTablet(12, 13, 13.5),
  },
  list: {
    gap: 12,
  },
  emptyState: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E9EDF4',
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadow.sm,
  },
  emptyStateTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#20242B',
  },
  emptyStateBody: {
    fontSize: 12.5,
    color: '#737A89',
    textAlign: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E9EDF4',
    padding: 14,
    ...Shadow.sm,
  },
  cardTablet: {
    borderRadius: 20,
    padding: 18,
  },
  cardUnread: {
    borderColor: '#D7E8FF',
    backgroundColor: '#FBFDFF',
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    position: 'relative',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#20242B',
  },
  cardTitleTablet: {
    fontSize: scaleForTablet(15, 16, 17),
  },
  cardTime: {
    fontSize: 11.5,
    color: '#8A91A0',
  },
  cardTimeTablet: {
    fontSize: scaleForTablet(12, 12.5, 13),
  },
  cardMessage: {
    marginTop: 6,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#626977',
    paddingRight: 10,
  },
  cardMessageTablet: {
    fontSize: scaleForTablet(13, 14, 14.5),
    lineHeight: scaleForTablet(19, 21, 22),
  },
  cardMeta: {
    marginTop: 8,
    fontSize: 11.5,
    color: '#7C8392',
    fontWeight: '500',
  },
  cardMetaTablet: {
    fontSize: scaleForTablet(12, 12.5, 13),
  },
  unreadDot: {
    position: 'absolute',
    top: 2,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: '#1C71D8',
  },
});
