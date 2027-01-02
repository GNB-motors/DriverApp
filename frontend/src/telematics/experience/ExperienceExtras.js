import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Switch, View, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Card, colors, radius, spacing, Badge } from '../../components/ui';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { DriverInbox } from '../screens/DriverScreens';
import { OperationalForm, RecordList, RecordDetail } from '../workflows/OperationalScreens';
import { FleetRecords } from '../workflows/FleetOperationalScreens';
import { ActionButton, ExperiencePage, UnavailableScreen, useExperienceCopy } from './ExperienceUI';
import { R } from '../theme/redesignTheme';
import { SectionLabel } from '../components/RedesignPrimitives';

const VOICE_PREF_KEY = 'hs_daily_report_voice_auto';
const VOICE_SAMPLES = {
  en: 'Today 7 trips, 850 km loaded. 3 bills are waiting for you.',
  hi: 'आज 7 ट्रिप, 850 किमी लोडेड। 3 बिल आपकी मंज़ूरी के लिए रुके हैं।',
  bn: 'আজ ৭টি ট্রিপ, ৮৫০ কিমি লোডেড। ৩টি বিল আপনার অনুমোদনের অপেক্ষায়।',
};

export function ExperienceSettings({ navigation }) {
  const c = useExperienceCopy();
  const { language, setLanguage } = useLanguage();
  const { user } = useAuth();
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [autoVoice, setAutoVoice] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(VOICE_PREF_KEY)
      .then((val) => {
        if (val != null) setAutoVoice(val === '1');
      })
      .catch(() => {});
    return () => {
      Speech.stop();
    };
  }, []);

  const toggleAutoVoice = () => {
    const next = !autoVoice;
    setAutoVoice(next);
    AsyncStorage.setItem(VOICE_PREF_KEY, next ? '1' : '0').catch(() => {});
  };

  const langCode = ['hi', 'bn'].includes(language) ? language : 'en';
  const langEnName = langCode === 'hi' ? 'Hindi' : langCode === 'bn' ? 'Bengali' : 'English';
  const samplePhrase = VOICE_SAMPLES[langCode] || VOICE_SAMPLES.en;

  const testVoice = async () => {
    setError('');
    setPlaying(true);
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      const voice = voices.find((item) => item.language?.toLowerCase().startsWith(langCode));
      if (!voice) {
        setError(c('voiceUnavailable'));
        setPlaying(false);
        return;
      }
      await Speech.stop();
      Speech.speak(samplePhrase, {
        language: langCode,
        voice: voice.identifier,
        onDone: () => setPlaying(false),
        onError: () => {
          setError(c('voiceFailed'));
          setPlaying(false);
        },
      });
    } catch {
      setError(c('voiceFailed'));
      setPlaying(false);
    }
  };

  const LANGUAGES = [
    { code: 'en', title: 'English', subtitle: 'English' },
    { code: 'hi', title: 'हिन्दी', subtitle: 'Hindi' },
    { code: 'bn', title: 'বাংলা', subtitle: 'Bengali' },
  ];

  return (
    <ExperiencePage title={c('settings')} navigation={navigation}>
      <SectionLabel title="APP LANGUAGE" />

      <View style={{ gap: 8 }}>
        {LANGUAGES.map((item) => {
          const isSelected = langCode === item.code;
          return (
            <Pressable
              key={item.code}
              onPress={() => setLanguage(item.code)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                minHeight: 68,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 18,
                backgroundColor: R.card,
                borderWidth: isSelected ? 2 : 1,
                borderColor: isSelected ? R.blue : R.border,
              }}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="h3" weight="extrabold" color={R.ink} style={{ fontSize: 19 }}>
                  {item.title}
                </AppText>
                <AppText variant="small" color={R.muted}>
                  {item.subtitle}
                </AppText>
              </View>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  borderWidth: isSelected ? 7 : 2,
                  borderColor: isSelected ? R.blue : R.inputBorder,
                  backgroundColor: R.card,
                }}
              />
            </Pressable>
          );
        })}
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderRadius: 18,
          backgroundColor: R.card,
          borderWidth: 1,
          borderColor: R.border,
        }}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="body" weight="bold" color={R.ink}>
            Read the daily report out loud
          </AppText>
          <AppText variant="small" color={R.muted}>
            At 9 pm, in {langEnName}
          </AppText>
        </View>
        <Switch
          value={autoVoice}
          onValueChange={toggleAutoVoice}
          trackColor={{ false: '#C9CFDD', true: R.blue }}
          thumbColor="#FFFFFF"
        />
      </View>

      <View
        style={{
          borderRadius: 18,
          backgroundColor: R.card,
          borderWidth: 1,
          borderColor: R.border,
          padding: 16,
          gap: 10,
        }}
      >
        <SectionLabel title="YOU WILL HEAR" style={{ paddingHorizontal: 0 }} />
        <AppText variant="body" color={R.ink} style={{ fontSize: 16, lineHeight: 22 }}>
          “{samplePhrase}”
        </AppText>
        <Pressable
          onPress={testVoice}
          disabled={playing}
          style={{
            minHeight: 48,
            borderRadius: 14,
            backgroundColor: R.blueTint,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            opacity: playing ? 0.6 : 1,
          }}
        >
          <Ionicons name="play" size={16} color={R.blue} />
          <AppText variant="body" weight="bold" color={R.blue}>
            {playing ? 'Playing sample…' : 'Play this'}
          </AppText>
        </Pressable>
        {error ? <AppText color={R.redInk} variant="caption">{error}</AppText> : null}
      </View>

      <Pressable
        onPress={() => navigation.navigate('Battery help')}
        style={{
          padding: 14,
          borderRadius: 14,
          backgroundColor: R.amberTint,
          borderWidth: 1,
          borderColor: R.amberStroke,
        }}
      >
        <AppText variant="small" weight="semibold" color={R.amberInk}>
          If alerts come late, turn off battery saver for this app in phone settings.
        </AppText>
      </Pressable>

      {user?.role === 'DRIVER' ? (
        <>
          <ActionButton label="Privacy & consent" tone="secondary" onPress={() => navigation.navigate('Privacy & consent')} />
          <ActionButton label="Location sharing" tone="secondary" onPress={() => navigation.navigate('Location sharing')} />
        </>
      ) : null}
    </ExperiencePage>
  );
}

export function BatteryHelp({ navigation }) {
  const [error, setError] = useState('');

  return (
    <ExperiencePage
      title="Background Alerts & Battery"
      subtitle="Keep fleet alerts and live location running without sleep restrictions."
      navigation={navigation}
    >
      {/* ── 1. WHAT IS THIS & WHY IS IT NEEDED ── */}
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="information-circle-outline" size={22} color={colors.primary} />
          <AppText variant="h3" weight="bold">Why Is This Needed?</AppText>
        </View>
        <AppText variant="small" muted>
          Modern Android devices (Samsung, Xiaomi/Redmi, Vivo, Oppo) automatically restrict or kill background apps to conserve battery life.
        </AppText>
        <AppText variant="small" muted>
          If GNB Motors is restricted by Android battery saver, you may experience:
        </AppText>
        <View style={{ gap: 8, paddingLeft: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <Ionicons name="alert-circle-outline" size={16} color="#DC2626" style={{ marginTop: 2 }} />
            <AppText variant="caption" style={{ flex: 1, lineHeight: 18 }}>
              <AppText variant="caption" weight="bold" color="#DC2626">Delayed Push Alerts: </AppText>
              SOS alarms, fuel theft, and vehicle speed violations won’t ring on your phone until you unlock it and open the app.
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <Ionicons name="navigate-outline" size={16} color="#D97706" style={{ marginTop: 2 }} />
            <AppText variant="caption" style={{ flex: 1, lineHeight: 18 }}>
              <AppText variant="caption" weight="bold" color="#D97706">Driver GPS Stops: </AppText>
              For drivers on trips, phone GPS location sharing will freeze when the phone screen turns off.
            </AppText>
          </View>
        </View>
      </Card>

      {/* ── 2. SIMPLE STEPS TO FIX ── */}
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="checkmark-done-circle-outline" size={22} color="#16A34A" />
          <AppText variant="h3" weight="bold">How to Disable Battery Restrictions</AppText>
        </View>

        {[
          { step: '1', title: 'Open App Settings', desc: 'Tap the button below to open this app’s system settings.' },
          { step: '2', title: 'Tap Battery / App Battery Usage', desc: 'Find the Battery or Battery Saver section.' },
          { step: '3', title: 'Select "Unrestricted"', desc: 'Choose "Unrestricted", "No restrictions", or "Don\'t optimize".' },
          { step: '4', title: 'Enable Autostart (Xiaomi / Vivo / Oppo)', desc: 'If available, turn ON "Autostart" and "Allow background activity".' },
        ].map((item) => (
          <View key={item.step} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: '#1E293B',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 2,
              }}
            >
              <AppText variant="caption" weight="bold" color="#FFFFFF">
                {item.step}
              </AppText>
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="small" weight="bold">{item.title}</AppText>
              <AppText variant="caption" muted>{item.desc}</AppText>
            </View>
          </View>
        ))}
      </Card>

      {/* ── 3. ACTION BUTTON ── */}
      <ActionButton
        label="Open Device App Settings"
        disabled={Platform.OS === 'web'}
        onPress={async () => {
          try {
            await Linking.openSettings();
          } catch {
            setError('Could not open device settings automatically. Please open Phone Settings > Apps > GNB Motors.');
          }
        }}
      />
      {error ? <AppText color={colors.error} variant="caption">{error}</AppText> : null}
    </ExperiencePage>
  );
}
// These aliases use the existing authenticated, persisted workflows.
export function UniversalCapture(props) { return <OperationalForm {...props} route={{ ...props.route, name: 'Upload document', params: { scope: 'personal' } }} />; }
export function FuelEntry(props) { return <OperationalForm {...props} route={{ ...props.route, name: 'Add fuel' }} />; }
export function PaperList(props) { return <RecordList {...props} route={{ ...props.route, params: { kind: 'documents' } }} />; }
export function PaperDetail(props) { return props.route?.params?.id ? <RecordDetail {...props} route={{ ...props.route, params: { ...props.route.params, kind: 'documents' } }} /> : <UnavailableScreen {...props} />; }
export function DriverPapersReview(props) { return <FleetRecords {...props} route={{ ...props.route, name: 'Fleet documents' }} />; }
export const ExperienceInbox = DriverInbox;
export function DocumentsExpiry(props) { return <RecordList {...props} route={{ ...props.route, params: { kind: 'documents' } }} />; }
