import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bell, CheckCircle2, CreditCard, Package, Wrench } from 'lucide-react-native';
import { Colors, Shadow } from '@/lib/theme';
import { useResponsiveMetrics } from '@/lib/responsive';
import { useTabScreenBottomSpace } from '@/lib/tabBar';
import { scaleForTablet } from '@/lib/tabletTypography';

const DUMMY_NOTIFICATIONS = [
  {
    id: 'notif-1',
    title: 'Order ready for pickup',
    body: 'Order LC-20260708-0006 is now ready at Shikha store.',
    time: '5 min ago',
    icon: Package,
    tone: '#EAF4FF',
    accent: '#1C71D8',
    unread: true,
  },
  {
    id: 'notif-2',
    title: 'Repair status updated',
    body: 'Rajesh Kumar repair request has moved to lens fitting stage.',
    time: '22 min ago',
    icon: Wrench,
    tone: '#FFF3E8',
    accent: '#D97706',
    unread: true,
  },
  {
    id: 'notif-3',
    title: 'Partial payment collected',
    body: 'Rs. 1,400 collected for order LC-20260708-0005 via Cash.',
    time: '1 hour ago',
    icon: CreditCard,
    tone: '#ECFDF3',
    accent: '#0F9F6E',
    unread: false,
  },
  {
    id: 'notif-4',
    title: 'Eye test submitted',
    body: 'A new eye test record was saved for customer Vidhyayabai.',
    time: 'Today, 11:40 AM',
    icon: CheckCircle2,
    tone: '#EEF2FF',
    accent: '#4F46E5',
    unread: false,
  },
];

export default function NotificationScreen() {
  const viewport = useResponsiveMetrics();
  const isTablet = viewport.isTablet;
  const bottomSafeSpace = useTabScreenBottomSpace(isTablet ? 32 : 20);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]}>Notifications</Text>
        <Text style={[styles.headerSubtext, isTablet && styles.headerSubtextTablet]}>
          Latest updates from orders, payments, repairs, and eye tests.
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
            {DUMMY_NOTIFICATIONS.length} notifications
          </Text>
        </View>

        <View style={styles.list}>
          {DUMMY_NOTIFICATIONS.map((item) => {
            const Icon = item.icon;

            return (
              <View
                key={item.id}
                style={[
                  styles.card,
                  isTablet && styles.cardTablet,
                  item.unread && styles.cardUnread,
                ]}
              >
                <View style={[styles.iconWrap, { backgroundColor: item.tone }]}>
                  <Icon size={isTablet ? scaleForTablet(18, 20, 22) : 18} color={item.accent} />
                </View>

                <View style={styles.cardBody}>
                  <View style={styles.cardTopRow}>
                    <Text style={[styles.cardTitle, isTablet && styles.cardTitleTablet]}>{item.title}</Text>
                    <Text style={[styles.cardTime, isTablet && styles.cardTimeTablet]}>{item.time}</Text>
                  </View>

                  <Text style={[styles.cardMessage, isTablet && styles.cardMessageTablet]}>
                    {item.body}
                  </Text>

                  {item.unread ? <View style={styles.unreadDot} /> : null}
                </View>
              </View>
            );
          })}
        </View>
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
