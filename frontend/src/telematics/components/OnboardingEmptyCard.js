import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui';
import { SUPPORT_CONTACTS, callSupportContact } from '../../services/supportContacts';
import { useManagerData } from '../context/ManagerDataContext';
import { R } from '../theme/redesignTheme';

/**
 * Reusable quick-action bar for operational empty states (Add Fuel + Call Support).
 */
export function QuickEmptyActions({
  navigation,
  onAddFuel,
  showAddFuel = true,
  showSupport = true,
  style,
}) {
  return (
    <View style={[s.quickRow, style]}>
      {showAddFuel ? (
        <Pressable
          onPress={() => {
            if (onAddFuel) onAddFuel();
            else navigation?.navigate?.('Fuel logs', { openUpload: true });
          }}
          accessibilityRole="button"
          style={({ pressed }) => [s.quickPrimaryBtn, pressed && { opacity: 0.9 }]}
        >
          <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
          <AppText variant="small" weight="bold" color="#FFFFFF" numberOfLines={1}>
            Add Fuel
          </AppText>
        </Pressable>
      ) : null}

      {showSupport && (
        <View style={s.quickSupportRow}>
          {SUPPORT_CONTACTS.map((contact) => (
            <Pressable
              key={contact.phone}
              onPress={() => callSupportContact(contact)}
              accessibilityRole="button"
              accessibilityLabel={`Call ${contact.name} at ${contact.displayPhone}`}
              style={({ pressed }) => [s.quickSupportBtn, pressed && { opacity: 0.9 }]}
            >
              <Ionicons name="call-outline" size={17} color={R.blue} />
              <AppText variant="small" weight="bold" color={R.blue} style={{ flexShrink: 1 }}>
                {contact.name}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/**
 * Guided setup card shown whenever an organization has 0 trucks or 0 drivers.
 * Gives direct actions for adding trucks, adding drivers, and calling support.
 */
export function OnboardingEmptyCard({
  navigation,
  missingTrucks = true,
  missingDrivers = true,
  title,
  subtitle,
  compact = false,
  showQuickFuel = false,
  showSupport = true,
  onAddFuel,
  style,
}) {
  const insets = useSafeAreaInsets();
  const { service, branchId, refresh } = useManagerData?.() || {};

  const [truckModalOpen, setTruckModalOpen] = useState(false);
  const [plate, setPlate] = useState('');
  const [chassis, setChassis] = useState('');
  const [model, setModel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const heading =
    title ||
    (missingTrucks && missingDrivers
      ? 'Set up your fleet in 2 easy steps'
      : missingTrucks
        ? 'Add your first truck'
        : 'Add your first driver');
  const desc =
    subtitle ||
    'Start tracking live locations, fuel bills, and trips right away.';

  const openTruckModal = () => {
    setFormError('');
    setTruckModalOpen(true);
  };

  const handleSaveTruck = async () => {
    const cleanPlate = plate.trim().toUpperCase().replace(/\s+/g, '');
    const cleanChassis = chassis.trim().toUpperCase();
    const cleanModel = model.trim();
    if (!cleanPlate || cleanPlate.length < 4) {
      setFormError('Enter a valid truck number plate (e.g. JH01AB1234).');
      return;
    }
    if (!cleanChassis || cleanChassis.length < 5) {
      setFormError('Enter the chassis / VIN number.');
      return;
    }
    if (!cleanModel) {
      setFormError('Enter truck model (e.g. Tata Signa 4825).');
      return;
    }
    if (!service?.createVehicle) {
      setFormError('Vehicle service unavailable. Please retry.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const bId = branchId && branchId !== 'all' ? branchId : undefined;
      await service.createVehicle(
        {
          registrationNumber: cleanPlate,
          chassisNumber: cleanChassis,
          model: cleanModel,
          vehicleType: 'TRUCK',
        },
        bId,
      );
      setTruckModalOpen(false);
      setPlate('');
      setChassis('');
      setModel('');
      await refresh?.();
      Alert.alert('Truck Added', `${cleanPlate} is now added to your fleet.`);
    } catch (err) {
      setFormError(err?.response?.data?.message || err?.message || 'Could not add truck.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[s.card, compact && s.cardCompact, style]}>
      <View style={s.topRow}>
        <View style={s.badgeIcon}>
          <Ionicons name="rocket-outline" size={22} color={R.blue} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="h3" weight="extrabold" color={R.ink}>
            {heading}
          </AppText>
          <AppText variant="small" color={R.muted} style={{ marginTop: 2 }}>
            {desc}
          </AppText>
        </View>
      </View>

      <View style={s.actionsCol}>
        {missingTrucks ? (
          <Pressable
            onPress={openTruckModal}
            accessibilityRole="button"
            style={({ pressed }) => [s.primaryBtn, pressed && { opacity: 0.9 }]}
          >
            <View style={s.btnLeft}>
              <Ionicons name="bus-outline" size={20} color="#FFFFFF" />
              <AppText variant="body" weight="bold" color="#FFFFFF">
                Add Your First Truck
              </AppText>
            </View>
            <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />
          </Pressable>
        ) : null}

        {missingDrivers ? (
          <Pressable
            onPress={() =>
              navigation?.navigate?.('Team & access', {
                openAddModal: true,
                defaultRole: 'DRIVER',
              })
            }
            accessibilityRole="button"
            style={({ pressed }) => [s.secondaryBtn, pressed && { opacity: 0.9 }]}
          >
            <View style={s.btnLeft}>
              <Ionicons name="person-add-outline" size={19} color={R.blue} />
              <AppText variant="body" weight="bold" color={R.blue}>
                Add Your First Driver
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={R.blue} />
          </Pressable>
        ) : null}

        {showSupport && SUPPORT_CONTACTS.map((contact) => (
          <Pressable
            key={contact.phone}
            onPress={() => callSupportContact(contact)}
            accessibilityRole="button"
            style={({ pressed }) => [s.supportBtn, pressed && { opacity: 0.9 }]}
          >
            <View style={s.btnLeft}>
              <Ionicons name="call-outline" size={19} color="#047857" />
              <AppText variant="small" weight="bold" color="#047857" style={{ flex: 1 }}>
                Setup help · {contact.name}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#047857" />
          </Pressable>
        ))}
      </View>

      {showQuickFuel ? (
        <QuickEmptyActions navigation={navigation} onAddFuel={onAddFuel} showSupport={showSupport} />
      ) : null}

      <Modal
        visible={truckModalOpen}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="slide"
        onRequestClose={() => !submitting && setTruckModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={s.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[s.modalCard, { paddingBottom: Math.max(insets.bottom + 18, 24) }]}>
            <View style={s.modalHeader}>
              <AppText variant="h3" weight="extrabold" color={R.ink}>
                Add Your First Truck
              </AppText>
              <Pressable
                onPress={() => !submitting && setTruckModalOpen(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color={R.muted} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              <View>
                <AppText variant="caption" weight="bold" color={R.muted} style={s.inputLabel}>
                  TRUCK NUMBER PLATE *
                </AppText>
                <TextInput
                  value={plate}
                  onChangeText={setPlate}
                  placeholder="e.g. JH01AB1234"
                  placeholderTextColor={R.subtle}
                  autoCapitalize="characters"
                  style={s.input}
                />
              </View>

              <View>
                <AppText variant="caption" weight="bold" color={R.muted} style={s.inputLabel}>
                  CHASSIS / VIN NUMBER *
                </AppText>
                <TextInput
                  value={chassis}
                  onChangeText={setChassis}
                  placeholder="e.g. MAT4481234567890"
                  placeholderTextColor={R.subtle}
                  autoCapitalize="characters"
                  style={s.input}
                />
              </View>

              <View>
                <AppText variant="caption" weight="bold" color={R.muted} style={s.inputLabel}>
                  TRUCK MODEL *
                </AppText>
                <TextInput
                  value={model}
                  onChangeText={setModel}
                  placeholder="e.g. Tata Signa 4825"
                  placeholderTextColor={R.subtle}
                  style={s.input}
                />
              </View>

              {formError ? (
                <AppText variant="small" color={R.redInk}>
                  {formError}
                </AppText>
              ) : null}

              <Pressable
                onPress={handleSaveTruck}
                disabled={submitting}
                style={({ pressed }) => [
                  s.saveBtn,
                  submitting && { opacity: 0.7 },
                  pressed && { opacity: 0.9 },
                ]}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <AppText variant="body" weight="bold" color="#FFFFFF">
                    Save Truck
                  </AppText>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 20,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    padding: 18,
    gap: 14,
  },
  cardCompact: {
    padding: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badgeIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  actionsCol: {
    gap: 9,
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: R.blue,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: R.blueTint,
    borderWidth: 1,
    borderColor: R.blueSoft,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  supportBtn: {
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  btnLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quickRow: {
    gap: 10,
    marginTop: 4,
  },
  quickSupportRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickPrimaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: R.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  quickSupportBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: R.blueTint,
    borderWidth: 1,
    borderColor: R.blueSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: R.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  inputLabel: {
    marginBottom: 5,
  },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: R.border,
    backgroundColor: R.canvas,
    paddingHorizontal: 12,
    fontSize: 15,
    color: R.ink,
  },
  saveBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
});

export default OnboardingEmptyCard;
