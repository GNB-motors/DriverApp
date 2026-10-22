import React, { useRef, useEffect, useState, useCallback } from 'react';
import { View, Pressable, Animated, Easing, StyleSheet, Linking, Share, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppText, colors, spacing, radius } from '../../../components/ui';
import useSosLocation from '../../../hooks/useSosLocation';
import { reportIncident } from '../../../services/incidentService';
import logger from '../../../utils/logger';
import { newClientIncidentId, reportStatus, shouldSendWithFix } from './sosReport';

const WHITE = '#FFFFFF';
const FAINT = 'rgba(255,255,255,0.12)';
const LINE = 'rgba(255,255,255,0.22)';
const MUTED = 'rgba(255,255,255,0.78)';

// India's public helplines. These are what actually gets a driver helped in the
// minutes that matter; the incident filed with the owner runs alongside them,
// not instead of them. So these stay at the top and the report runs in the
// background.
const HELPLINES = {
  accident: [{ label: 'Call 112 · Emergency', number: '112' }, { label: 'Call 1033 · Highway helpline', number: '1033' }],
  breakdown: [{ label: 'Call 1033 · Highway helpline', number: '1033' }, { label: 'Call 112 · Emergency', number: '112' }],
  theft: [{ label: 'Call 112 · Police', number: '112' }],
  medical: [{ label: 'Call 108 · Ambulance', number: '108' }, { label: 'Call 112 · Emergency', number: '112' }],
};

// The SOS option keys the incident types, one for one.
const INCIDENT_TYPE = {
  accident: 'ACCIDENT',
  breakdown: 'BREAKDOWN',
  theft: 'THEFT',
  medical: 'MEDICAL',
};

/**
 * 25 · SOS — get help now, and record what happened.
 *
 * The screen files an incident for the driver the moment it opens, and then says
 * plainly what came back — including the case where the report landed but the
 * owner could not match it to a truck. It used to say "not sent to your owner
 * automatically", which was honest while no backend existed; now it files, so
 * the honesty has moved to the result line. It says "recorded", not "sent":
 * there is no owner push yet, and a driver told "sent" waits for a call nobody
 * was told to make.
 *
 * The report is fired once per mount and reuses one `clientIncidentId`, so
 * "Try again" after a dropped signal produces one incident, not five. When the
 * phone's first send carried no GPS fix and one arrives seconds later, the same
 * key is sent once more so the backend can fill the blank in — still one
 * incident.
 */
export default function SOSEmergencyActiveScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  // Route params can arrive from a deep link: only known keys pick helplines,
  // and the title is a short plain string before it goes into a shared message.
  const key = route.params?.key;
  const lines = typeof key === 'string' && Object.prototype.hasOwnProperty.call(HELPLINES, key)
    ? HELPLINES[key]
    : HELPLINES.accident;
  const rawTitle = route.params?.title;
  const title = typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim().slice(0, 40) : 'Emergency';
  const { label: locationLabel, shareText, fixForReport } = useSosLocation();
  const ping = useRef(new Animated.Value(0)).current;

  const [report, setReport] = useState({ state: 'sending', incident: null, error: null, hadFix: false });
  const clientIncidentId = useRef(newClientIncidentId()).current;
  const incidentType = INCIDENT_TYPE[key] || INCIDENT_TYPE.accident;

  const send = useCallback(async () => {
    // Whether this attempt carries a position is decided HERE and remembered,
    // so the screen describes the report that was actually filed rather than
    // the fix the phone happened to have a moment later.
    const hadFix = !!fixForReport;
    setReport({ state: 'sending', incident: null, error: null, hadFix });
    try {
      const incident = await reportIncident({
        type: incidentType,
        coords: fixForReport,
        clientIncidentId,
        platform: Platform.OS,
      });
      setReport({ state: 'sent', incident, error: null, hadFix });
    } catch (err) {
      logger.warn('SOS report failed:', err.message || err);
      setReport({ state: 'failed', incident: null, error: err, hadFix });
    }
  }, [incidentType, fixForReport, clientIncidentId]);

  // A send that FAILED created nothing, so a fix arriving afterwards is worth
  // one more try under the same client key — that is still exactly one incident.
  const retriedWithFix = useRef(false);
  useEffect(() => {
    if (report.state !== 'failed' || retriedWithFix.current || !fixForReport) return;
    retriedWithFix.current = true;
    send();
  }, [report.state, fixForReport, send]);

  // The common case is the opposite one: the send on mount SUCCEEDED, and it
  // succeeded with no fix because GPS takes seconds. The report is already on
  // file, so nothing above re-sends it — and without this the dispatcher reads
  // "no location, call the driver" for a truck the phone pinned two seconds
  // later. Sending the SAME clientIncidentId again lets the backend fill the
  // blank in; it returns the same incident, so it is still exactly one row.
  //
  // A failure here changes NOTHING on screen. This is an enrichment of a report
  // that already landed, not the report itself, and it must never be able to
  // turn a filed emergency into "Not sent".
  const refilledWithFix = useRef(false);
  useEffect(() => {
    if (refilledWithFix.current) return;
    const wanted = shouldSendWithFix({
      state: report.state,
      hadFix: report.hadFix,
      hasFix: !!fixForReport,
    });
    if (!wanted) return;
    refilledWithFix.current = true;
    (async () => {
      try {
        const incident = await reportIncident({
          type: incidentType,
          coords: fixForReport,
          clientIncidentId,
          platform: Platform.OS,
        });
        setReport({ state: 'sent', incident, error: null, hadFix: true });
      } catch (err) {
        logger.warn('SOS location follow-up failed:', err.message || err);
      }
    })();
  }, [report.state, report.hadFix, fixForReport, incidentType, clientIncidentId]);

  useEffect(() => {
    send();
    // Mount only. The retry paths below are explicit taps, not a timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const status = reportStatus(report.state, report.incident, report.error, {
    hasFix: report.hadFix,
  });

  const call = (number) => Linking.openURL(`tel:${number}`).catch(() => {});
  const shareLocation = () => {
    Share.share({ message: `${title} — I need help. ${shareText}` }).catch(() => {});
  };

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(ping, { toValue: 1, duration: 2000, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [ping]);

  const scale = ping.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] });
  const opacity = ping.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] });

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg }]}>
      <StatusBar style="light" />

      <View style={styles.topRow}>
        <View style={styles.reportCard}>
          <AppText variant="label" color={MUTED}>SOS</AppText>
          <AppText variant="small" weight="bold" color={WHITE}>{status.headline}</AppText>
          <AppText variant="small" color={MUTED}>{status.detail}</AppText>
          {report.state === 'failed' ? (
            <Pressable style={styles.retryBtn} onPress={send}>
              <AppText variant="small" weight="bold" color={WHITE}>Try again</AppText>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.center}>
        <View style={styles.iconWrap}>
          <Animated.View style={[styles.ring, { transform: [{ scale }], opacity }]} />
          <View style={styles.iconCore}><Ionicons name="warning" size={38} color={colors.error} /></View>
        </View>
        <AppText variant="h1" weight="extrabold" color={WHITE} center style={styles.headline}>{title}</AppText>
        <AppText variant="body" color={MUTED} center style={styles.body}>
          Call for help now. Your owner has this report and can see where your phone says you are.
        </AppText>
      </View>

      <View style={styles.locCard}>
        <Ionicons name="location" size={16} color={WHITE} />
        <AppText variant="small" color={WHITE}>Your location · </AppText>
        <AppText variant="small" mono color={MUTED}>{locationLabel}</AppText>
      </View>

      <View style={styles.actions}>
        {lines.map((h) => (
          <Pressable key={h.number} style={styles.callBtn} onPress={() => call(h.number)}>
            <Ionicons name="call" size={18} color={colors.error} />
            <AppText variant="h3" weight="bold" color={colors.error}>{h.label}</AppText>
          </Pressable>
        ))}
        <Pressable style={styles.safeBtn} onPress={shareLocation}>
          <AppText variant="bodyStrong" weight="bold" color={WHITE}>Share my location</AppText>
        </Pressable>
        <Pressable style={styles.safeBtn} onPress={() => navigation.popToTop()}>
          <AppText variant="bodyStrong" weight="bold" color={WHITE}>I am safe · close</AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.error, paddingHorizontal: spacing.lg },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  reportCard: { flex: 1, backgroundColor: FAINT, borderRadius: radius.lg, borderWidth: 1, borderColor: LINE, padding: 12, gap: 3 },
  retryBtn: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.full, borderWidth: 1, borderColor: LINE },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  iconWrap: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  ring: { position: 'absolute', width: 96, height: 96, borderRadius: 48, backgroundColor: 'rgba(255,255,255,0.4)' },
  iconCore: { width: 84, height: 84, borderRadius: 42, backgroundColor: WHITE, alignItems: 'center', justifyContent: 'center' },
  headline: { marginTop: spacing.sm },
  body: { maxWidth: 320 },
  locCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: FAINT, borderRadius: radius.lg,
    borderWidth: 1, borderColor: LINE, padding: 14, marginBottom: spacing.md,
  },
  actions: { gap: spacing.sm },
  callBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, height: 54, borderRadius: radius.lg, backgroundColor: WHITE },
  safeBtn: { height: 54, borderRadius: radius.lg, borderWidth: 1.5, borderColor: LINE, alignItems: 'center', justifyContent: 'center' },
});
