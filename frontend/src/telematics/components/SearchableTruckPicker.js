import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

function normalizePlate(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\s\-_]+/g, '');
}

function getVehicleId(v) {
  return v?.id || v?._id || '';
}

function getVehiclePlate(v) {
  return v?.registrationNumber || v?.plate || 'Truck';
}

/**
 * Inline searchable truck dropdown designed for use inside forms and modals
 * (avoids nested React Native Modals on Android while supporting fast filtering).
 */
export function SearchableTruckPicker({
  vehicles = [],
  selectedId = '',
  onSelect,
  label,
  placeholder = 'Choose a truck...',
  searchPlaceholder = 'Search truck number or model...',
  emptyLabel = 'No matching trucks found',
  optional = false,
  defaultOpen = false,
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const [query, setQuery] = useState('');

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => getVehicleId(v) === selectedId) || null,
    [vehicles, selectedId],
  );

  const filteredVehicles = useMemo(() => {
    const qRaw = query.trim().toLowerCase();
    if (!qRaw) return vehicles;
    const qNorm = normalizePlate(qRaw);
    return vehicles.filter((v) => {
      const plate = getVehiclePlate(v).toLowerCase();
      const plateNorm = normalizePlate(plate);
      const model = String(v?.model || '').toLowerCase();
      const driver = String(v?.driverName || '').toLowerCase();
      return (
        plate.includes(qRaw)
        || plateNorm.includes(qNorm)
        || model.includes(qRaw)
        || driver.includes(qRaw)
      );
    });
  }, [vehicles, query]);

  const handleSelect = (vId) => {
    if (typeof onSelect === 'function') {
      onSelect(vId);
    }
    setQuery('');
    if (!defaultOpen) {
      setOpen(false);
    }
  };

  const handleClear = () => {
    if (typeof onSelect === 'function') {
      onSelect('');
    }
    setQuery('');
  };

  return (
    <View style={s.wrapper}>
      {label ? <Text style={s.label}>{label}</Text> : null}

      <View style={s.triggerRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setOpen((prev) => !prev)}
          style={[
            s.trigger,
            open && s.triggerOpen,
            selectedVehicle && s.triggerSelected,
          ]}
        >
          <Ionicons
            name="bus-outline"
            size={18}
            color={selectedVehicle ? '#1A56DB' : '#64748B'}
          />
          <View style={s.triggerTextWrap}>
            {selectedVehicle ? (
              <>
                <Text style={s.triggerValue} numberOfLines={1}>
                  {getVehiclePlate(selectedVehicle)}
                </Text>
                {selectedVehicle.model ? (
                  <Text style={s.triggerSub} numberOfLines={1}>
                    {selectedVehicle.model}
                  </Text>
                ) : null}
              </>
            ) : (
              <Text style={s.triggerPlaceholder} numberOfLines={1}>
                {placeholder}
              </Text>
            )}
          </View>
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={18}
            color="#64748B"
          />
        </TouchableOpacity>

        {optional && selectedVehicle ? (
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={handleClear}
            style={s.clearBtn}
            accessibilityLabel="Clear selected truck"
          >
            <Ionicons name="close-circle" size={20} color="#64748B" />
          </TouchableOpacity>
        ) : null}
      </View>

      {open ? (
        <View style={s.dropdownPanel}>
          <View style={s.searchBox}>
            <Ionicons name="search-outline" size={16} color="#64748B" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={searchPlaceholder}
              placeholderTextColor="#94A3B8"
              style={s.searchInput}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            {query.length > 0 ? (
              <TouchableOpacity
                onPress={() => setQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={16} color="#64748B" />
              </TouchableOpacity>
            ) : null}
          </View>

          <ScrollView
            style={s.listScroll}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
          >
            {optional && selectedId ? (
              <TouchableOpacity
                style={s.optionRow}
                onPress={() => handleSelect('')}
              >
                <Text style={s.clearOptionText}>All / No specific truck</Text>
              </TouchableOpacity>
            ) : null}

            {filteredVehicles.length === 0 ? (
              <View style={s.emptyRow}>
                <Text style={s.emptyText}>{emptyLabel}</Text>
              </View>
            ) : (
              filteredVehicles.map((v) => {
                const vId = getVehicleId(v);
                const isSelected = vId === selectedId;
                return (
                  <TouchableOpacity
                    key={vId || getVehiclePlate(v)}
                    activeOpacity={0.75}
                    style={[s.optionRow, isSelected && s.optionRowActive]}
                    onPress={() => handleSelect(vId)}
                  >
                    <View style={s.optionTextWrap}>
                      <Text
                        style={[s.optionPlate, isSelected && s.optionPlateActive]}
                        numberOfLines={1}
                      >
                        {getVehiclePlate(v)}
                      </Text>
                      {(v.model || v.driverName) ? (
                        <Text style={s.optionMeta} numberOfLines={1}>
                          {[v.model, v.driverName].filter(Boolean).join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={18} color="#1A56DB" />
                    ) : null}
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrapper: {
    marginBottom: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  triggerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trigger: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  triggerOpen: {
    borderColor: '#1A56DB',
    backgroundColor: '#FFFFFF',
  },
  triggerSelected: {
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
  },
  triggerTextWrap: {
    flex: 1,
  },
  triggerValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  triggerSub: {
    fontSize: 11,
    color: '#475569',
    marginTop: 1,
  },
  triggerPlaceholder: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  clearBtn: {
    width: 40,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropdownPanel: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 4,
  },
  listScroll: {
    maxHeight: 190,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  optionRowActive: {
    backgroundColor: '#EFF6FF',
  },
  optionTextWrap: {
    flex: 1,
    paddingRight: 8,
  },
  optionPlate: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  optionPlateActive: {
    color: '#1A56DB',
  },
  optionMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  clearOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  emptyRow: {
    paddingHorizontal: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 12,
    color: '#64748B',
  },
});

export default SearchableTruckPicker;
