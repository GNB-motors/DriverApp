import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '../../components/ui';
import {
  FLOATING_TAB_ROW_HEIGHT,
  FLOATING_TAB_TOP_PADDING,
  R,
  TONE_STYLES,
  floatingShadow,
  floatingTabBarHeight,
} from '../theme/redesignTheme';

/**
 * Brand App Top Bar (R01, R02, R04)
 * - Wordmark "Highway Sahayak" on the left
 * - Branch pill on the right: lock icon when Manager (fixed branch),
 *   chevron-down interactive selector when Owner (canSwitchBranch)
 */
export function AppTopBar({
  branchName = 'Selected branch',
  canSwitchBranch = false,
  onPressBranch,
}) {
  const insets = useSafeAreaInsets();
  const BranchWrapper = canSwitchBranch && onPressBranch ? Pressable : View;

  return (
    <View
      style={[
        s.topBar,
        {
          paddingTop: insets.top + 10,
          paddingLeft: 16 + insets.left,
          paddingRight: 16 + insets.right,
        },
      ]}
    >
      <StatusBar style="dark" />
      <AppText variant="h3" weight="extrabold" color={R.blue} style={s.brandText} numberOfLines={1}>
        Highway Sahayak
      </AppText>

      <View style={s.topRight}>
        <BranchWrapper
          onPress={canSwitchBranch ? onPressBranch : undefined}
          accessibilityRole={canSwitchBranch ? 'button' : undefined}
          accessibilityLabel={`Branch: ${branchName}`}
          style={
            canSwitchBranch && onPressBranch
              ? ({ pressed }) => [s.branchPill, pressed && { opacity: 0.85 }]
              : s.branchPill
          }
        >
          {canSwitchBranch ? (
            <Ionicons name="business-outline" size={14} color={R.blue} />
          ) : (
            <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={R.blue} strokeWidth={2.4} strokeLinecap="round">
              <Rect x="5" y="11" width="14" height="10" rx="2" />
              <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </Svg>
          )}
          <AppText variant="small" weight="bold" color={R.blue} numberOfLines={1} style={s.branchPillLabel}>
            {branchName}
          </AppText>
          {canSwitchBranch ? <Ionicons name="chevron-down" size={14} color={R.blue} /> : null}
        </BranchWrapper>
      </View>
    </View>
  );
}

/**
 * Clean flat sub-screen header matching R06-R29
 * - 44x44 rounded-14 Back button with subtle border (#E2E6EF)
 * - 20px DM Sans 800 title + optional subtitle
 * - Optional right slot (+ Bill, 1 of 3, Urgent pill, Speaker button, + Add)
 */
export function FlatHeader({
  title,
  subtitle,
  onBack,
  right,
  backgroundColor = R.canvas,
  borderBottom = false,
  onPressTitle,
}) {
  const insets = useSafeAreaInsets();
  const TitleWrap = onPressTitle ? Pressable : View;
  return (
    <View
      style={[
        s.flatHeader,
        {
          backgroundColor,
          paddingTop: insets.top + 8,
          paddingLeft: 16 + insets.left,
          paddingRight: 16 + insets.right,
        },
        borderBottom && { borderBottomWidth: 1, borderBottomColor: R.border },
      ]}
    >
      <StatusBar style="dark" />
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          style={({ pressed }) => [s.backSquare, pressed && { opacity: 0.75 }]}
        >
          <Ionicons name="chevron-back" size={20} color={R.ink} />
        </Pressable>
      ) : null}
      <TitleWrap onPress={onPressTitle} style={s.flatHeaderTitleWrap}>
        <AppText variant="h2" weight="extrabold" color={R.ink} numberOfLines={1} style={s.flatTitle}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={R.muted} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </TitleWrap>
      {right ? <View style={s.flatRight}>{right}</View> : null}
    </View>
  );
}

/**
 * Floating Pill Bottom Tab Bar matching R01-R05
 * Exact layout: Home | Drivers | Live (raised center #2F58EE/#213EA7 circle) | Alerts (red badge) | More
 */
export function FloatingPillTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <View pointerEvents="box-none" style={s.tabWrap}>
      <View style={[s.tabBar, { paddingBottom: bottomPad, minHeight: floatingTabBarHeight(insets.bottom) }]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : typeof options.title === 'string'
                ? options.title
                : route.name;
          const badge = options.tabBarBadge;
          const isCenterLive = route.name === 'Live';

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          const iconColor = focused ? R.blue : R.muted;

          if (isCenterLive) {
            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                style={s.tabItemCenter}
              >
                <View
                  style={[
                    s.liveCircle,
                    { backgroundColor: focused ? R.blue : R.blueLive },
                    floatingShadow(),
                  ]}
                >
                  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round">
                    <Circle cx="12" cy="12" r="7" />
                    <Circle cx="12" cy="12" r="2.5" fill="#FFFFFF" />
                    <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                  </Svg>
                </View>
                <AppText
                  variant="caption"
                  weight={focused ? 'extrabold' : 'semibold'}
                  color={focused ? R.blue : R.muted}
                  style={s.tabLabel}
                  numberOfLines={1}
                >
                  {label}
                </AppText>
              </Pressable>
            );
          }

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              style={s.tabItem}
            >
              <View style={s.tabIconBox}>
                {route.name === 'Home' ? (
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={iconColor} strokeWidth={2.2} strokeLinejoin="round">
                    <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
                  </Svg>
                ) : route.name === 'Drivers' ? (
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={iconColor} strokeWidth={2.2} strokeLinecap="round">
                    <Circle cx="9" cy="8" r="3.5" />
                    <Path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
                    <Circle cx="17" cy="9" r="2.5" />
                    <Path d="M17 14.5c2.4 0 4 1.6 4.5 4" />
                  </Svg>
                ) : route.name === 'Alerts' ? (
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={iconColor} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
                    <Path d="M10 21h4" />
                  </Svg>
                ) : (
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={iconColor} strokeWidth={2.2}>
                    <Rect x="4" y="4" width="6" height="6" rx="1.5" />
                    <Rect x="14" y="4" width="6" height="6" rx="1.5" />
                    <Rect x="4" y="14" width="6" height="6" rx="1.5" />
                    <Rect x="14" y="14" width="6" height="6" rx="1.5" />
                  </Svg>
                )}

                {badge != null && Number(badge) > 0 ? (
                  <View style={s.alertBadge}>
                    <AppText variant="caption" weight="extrabold" color="#FFFFFF" style={s.badgeText}>
                      {Number(badge) > 99 ? '99+' : badge}
                    </AppText>
                  </View>
                ) : null}
              </View>

              <AppText
                variant="caption"
                weight={focused ? 'extrabold' : 'semibold'}
                color={focused ? R.blue : R.muted}
                style={s.tabLabel}
                numberOfLines={1}
              >
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Status Pill Badge
 */
export function TonePill({ label, tone = 'neutral', dotColor, style }) {
  const t = TONE_STYLES[tone] || TONE_STYLES.neutral;
  return (
    <View style={[s.tonePill, { backgroundColor: t.bg }, style]}>
      {dotColor ? <View style={[s.pillDot, { backgroundColor: dotColor }]} /> : null}
      <AppText variant="caption" weight="bold" color={t.fg} style={s.tonePillText} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/**
 * Uppercase Section Label matching R02, R04, R05, R06, R10, R23, R26
 */
export function SectionLabel({ title, color = R.muted, right, style }) {
  return (
    <View style={[s.sectionLabelRow, style]}>
      <AppText variant="caption" weight="bold" color={color} style={s.sectionLabelText}>
        {title}
      </AppText>
      {right || null}
    </View>
  );
}

/**
 * Filter Pill Chip Row (All, Speed, Fuel, Idle, Papers / All, On road, Done)
 */
export function PillFilterRow({ options, value, onChange, style }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[s.chipRow, style]}
    >
      {options.map((opt) => {
        const key = typeof opt === 'string' ? opt : opt.value;
        const label = typeof opt === 'string' ? opt : opt.label;
        const dotColor = typeof opt === 'object' ? opt.dotColor : null;
        const active = value === key;
        return (
          <Pressable
            key={String(key)}
            onPress={() => onChange?.(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              s.filterChip,
              active ? s.filterChipOn : s.filterChipOff,
            ]}
          >
            {dotColor ? (
              <View style={[s.chipDot, { backgroundColor: active ? '#FFFFFF' : dotColor }]} />
            ) : null}
            <AppText
              variant="small"
              weight="bold"
              color={active ? '#FFFFFF' : R.ink}
              numberOfLines={1}
            >
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Branch Picker Sheet (Owner role)
 */
export function BranchPickerSheet({
  visible,
  branches = [],
  selectedBranchId,
  onSelect,
  onClose,
  title = 'Branch',
  allLabel = 'All branches',
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!visible} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={s.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[s.sheetCard, { paddingBottom: Math.max(insets.bottom + 14, 24) }]}>
          <View style={s.sheetHandle} />
          <AppText variant="h2" weight="extrabold" color={R.ink}>
            {title}
          </AppText>
          <ScrollView style={s.sheetList} showsVerticalScrollIndicator={false}>
            {branches.map((b) => {
              const selected = String(b.id) === String(selectedBranchId);
              const name =
                b.id === 'all' && (!b.name || b.name === 'Authorized branches' || b.name === 'All branches')
                  ? allLabel
                  : b.name || b.id;
              return (
                <Pressable
                  key={String(b.id)}
                  onPress={() => {
                    onSelect?.(b.id);
                    onClose?.();
                  }}
                  style={[s.radioCard, selected && s.radioCardActive]}
                >
                  <Ionicons
                    name={b.id === 'all' ? 'layers-outline' : 'business-outline'}
                    size={18}
                    color={selected ? R.blue : R.muted}
                  />
                  <AppText
                    variant="body"
                    weight={selected ? 'bold' : 'semibold'}
                    color={selected ? R.blue : R.ink}
                    style={{ flex: 1 }}
                  >
                    {name}
                  </AppText>
                  <View style={[s.radioDot, selected && s.radioDotActive]} />
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable onPress={onClose} style={s.sheetCancelBtn}>
            <AppText variant="body" weight="bold" color={R.muted}>
              Cancel
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/**
 * R16: Driver is driving (Call Safety Check BottomSheet)
 */
export function DrivingSafetySheet({
  visible,
  driverName = 'Driver',
  speedKmph = 0,
  onCallAnyway,
  onClose,
}) {
  const insets = useSafeAreaInsets();
  const shortName = String(driverName || 'Driver').trim().split(/\s+/)[0] || 'Driver';
  return (
    <Modal visible={!!visible} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={s.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[s.sheetCard, { paddingBottom: Math.max(insets.bottom + 14, 24) }]}>
          <View style={s.sheetHandle} />
          <View style={s.drivingBadgeRow}>
            <TonePill
              tone="green"
              dotColor={R.green}
              label={
                Number.isFinite(speedKmph) && speedKmph > 0
                  ? `Driving · ${Math.round(speedKmph)} km/h`
                  : 'Driving now'
              }
            />
          </View>
          <AppText variant="h2" weight="extrabold" color={R.ink} style={s.sheetTitle}>
            {shortName} is driving
          </AppText>
          <AppText variant="body" color={R.muted}>
            Better not to call while on the road.
          </AppText>

          <Pressable
            onPress={onCallAnyway}
            accessibilityRole="button"
            style={({ pressed }) => [s.primaryCta, pressed && { opacity: 0.9 }]}
          >
            <AppText variant="body" weight="bold" color="#FFFFFF">
              Call anyway, it&apos;s urgent
            </AppText>
          </Pressable>

          <Pressable onPress={onClose} accessibilityRole="button" style={s.sheetCancelBtn}>
            <AppText variant="body" weight="bold" color={R.muted}>
              Cancel
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/**
 * R17: Remind me later BottomSheet (3 radio timings + dynamic CTA)
 */
const DEFAULT_SNOOZE_OPTIONS = [
  { id: '30m', minutes: 30, label: 'In 30 minutes', cta: 'Remind me in 30 minutes' },
  { id: '2h', minutes: 120, label: 'In 2 hours', cta: 'Remind me in 2 hours' },
  { id: 'tomorrow', minutes: 960, label: 'Tomorrow, 9 am', cta: 'Remind me tomorrow, 9 am' },
];

export function RemindMeLaterSheet({
  visible,
  options = DEFAULT_SNOOZE_OPTIONS,
  onConfirm,
  onClose,
}) {
  const insets = useSafeAreaInsets();
  const [selectedId, setSelectedId] = useState(options[1]?.id || options[0]?.id);
  const current = useMemo(
    () => options.find((o) => o.id === selectedId) || options[1] || options[0],
    [options, selectedId],
  );

  return (
    <Modal visible={!!visible} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={s.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[s.sheetCard, { paddingBottom: Math.max(insets.bottom + 14, 24) }]}>
          <View style={s.sheetHandle} />
          <AppText variant="h2" weight="extrabold" color={R.ink} style={s.sheetTitle}>
            Remind me later
          </AppText>
          <AppText variant="body" color={R.muted}>
            Takes this off your list until then.
          </AppText>

          <View style={s.radioStack}>
            {options.map((opt) => {
              const on = opt.id === current?.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setSelectedId(opt.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[s.radioCard, on && s.radioCardActive]}
                >
                  <View style={[s.radioDot, on && s.radioDotActive]} />
                  <AppText
                    variant="body"
                    weight={on ? 'bold' : 'semibold'}
                    color={on ? R.blue : R.ink}
                    style={{ flex: 1 }}
                  >
                    {opt.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => current && onConfirm?.(current.minutes, current)}
            accessibilityRole="button"
            style={({ pressed }) => [s.primaryCta, pressed && { opacity: 0.9 }]}
          >
            <AppText variant="body" weight="bold" color="#FFFFFF">
              {current?.cta || 'Remind me'}
            </AppText>
          </Pressable>

          <Pressable onPress={onClose} accessibilityRole="button" style={s.sheetCancelBtn}>
            <AppText variant="body" weight="bold" color={R.muted}>
              Cancel
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Vertical dot timeline (R06, R07, R08, R20)
 */
export function VerticalTimeline({ items = [] }) {
  if (!items.length) return null;
  return (
    <View style={s.tlWrap}>
      {items.map((item, idx) => {
        const last = idx === items.length - 1;
        const dotColor = item.dotColor || (idx === items.length - 1 ? R.red : R.blue);
        return (
          <View key={item.id || `${item.time}-${idx}`} style={s.tlRow}>
            <View style={s.tlRailCol}>
              <View style={[s.tlDot, { backgroundColor: dotColor }]} />
              {!last ? <View style={s.tlLine} /> : null}
            </View>
            <View style={[s.tlContent, !last && s.tlContentGap]}>
              <View style={s.tlTitleRow}>
                {item.time ? (
                  <AppText variant="small" weight="extrabold" color={R.ink}>
                    {item.time}{' '}
                  </AppText>
                ) : null}
                <AppText variant="small" weight={item.bold ? 'bold' : 'semibold'} color={R.ink} style={{ flex: 1 }}>
                  {item.label}
                </AppText>
              </View>
              {item.meta ? (
                <AppText variant="caption" color={R.muted}>
                  {item.meta}
                </AppText>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 10,
    backgroundColor: R.card,
    borderBottomWidth: 1,
    borderBottomColor: R.border,
  },
  brandText: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
    flexShrink: 1,
    marginRight: 4,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  branchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 99,
    backgroundColor: R.blueTint,
    maxWidth: 138,
  },
  branchPillLabel: {
    fontSize: 14,
    lineHeight: 18,
    flexShrink: 1,
  },
  msgBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  msgBadge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: R.red,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    lineHeight: 13,
  },

  flatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
  },
  backSquare: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: R.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  flatHeaderTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  flatTitle: {
    fontSize: 20,
    lineHeight: 24,
  },
  flatRight: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  tabWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
  },
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: R.border,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingTop: FLOATING_TAB_TOP_PADDING,
    shadowColor: R.tabShadow,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 14,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
    height: FLOATING_TAB_ROW_HEIGHT,
  },
  tabItemCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
    height: FLOATING_TAB_ROW_HEIGHT,
    position: 'relative',
  },
  tabIconBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    width: 32,
    height: 26,
  },
  liveCircle: {
    position: 'absolute',
    top: -26,
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 11.5,
    lineHeight: 14,
  },
  alertBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: R.red,
    alignItems: 'center',
    justifyContent: 'center',
  },

  tonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: 99,
    alignSelf: 'flex-start',
  },
  pillDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tonePillText: {
    fontSize: 12.5,
    lineHeight: 16,
  },

  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  sectionLabelText: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.72,
    textTransform: 'uppercase',
  },

  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 13,
    borderRadius: 99,
    borderWidth: 1,
  },
  filterChipOn: {
    backgroundColor: R.blue,
    borderColor: R.blue,
  },
  filterChipOff: {
    backgroundColor: '#FFFFFF',
    borderColor: R.border,
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },

  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 21, 42, 0.45)',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: 12,
    paddingHorizontal: 18,
    gap: 10,
    maxHeight: '85%',
  },
  sheetHandle: {
    width: 44,
    height: 5,
    borderRadius: 5,
    backgroundColor: R.borderStrong,
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetTitle: {
    fontSize: 22,
    lineHeight: 27,
  },
  sheetList: {
    maxHeight: 340,
  },
  drivingBadgeRow: {
    flexDirection: 'row',
    marginTop: 2,
  },
  radioStack: {
    gap: 8,
    marginVertical: 4,
  },
  radioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: R.border,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  radioCardActive: {
    backgroundColor: R.blueTint,
    borderColor: R.blue,
  },
  radioDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#C9CFDD',
    backgroundColor: '#FFFFFF',
  },
  radioDotActive: {
    borderWidth: 7,
    borderColor: R.blue,
    backgroundColor: '#FFFFFF',
  },
  primaryCta: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    paddingHorizontal: 16,
  },
  softCta: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  sheetCancelBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },

  tlWrap: {
    gap: 0,
  },
  tlRow: {
    flexDirection: 'row',
    gap: 12,
  },
  tlRailCol: {
    width: 14,
    alignItems: 'center',
  },
  tlDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 5,
  },
  tlLine: {
    width: 2,
    flex: 1,
    backgroundColor: R.border,
    marginVertical: 3,
  },
  tlContent: {
    flex: 1,
    minWidth: 0,
  },
  tlContentGap: {
    paddingBottom: 14,
  },
  tlTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
  },
});
