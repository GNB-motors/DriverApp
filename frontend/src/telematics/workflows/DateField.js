import React, { useState } from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText, colors, radius } from "../../components/ui";
import CustomCalendarModal from "../../components/ui/CustomCalendarModal";

export default function DateField({
  label,
  value,
  onChange,
  disabled,
  includeTime = true,
}) {
  const [mode, setMode] = useState(null);
  const parsed = value ? new Date(value) : new Date();
  const date = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  const dateLabel = value
    ? date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Choose date";
  const timeLabel = value
    ? date.toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "Choose time";

  return (
    <View style={{ gap: 8 }}>
      <AppText variant="label" muted>
        {label}
      </AppText>
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          disabled={disabled}
          onPress={() => setMode("date")}
          style={({ pressed }) => [
            s.box,
            disabled && s.disabled,
            pressed && !disabled && s.pressed,
          ]}
        >
          <Ionicons name="calendar-outline" size={18} color={colors.primary} />
          <AppText weight="semibold" numberOfLines={1} style={{ flex: 1 }}>
            {dateLabel}
          </AppText>
        </Pressable>

        {includeTime && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change time"
            disabled={disabled}
            onPress={() => setMode("time")}
            style={({ pressed }) => [
              s.box,
              disabled && s.disabled,
              pressed && !disabled && s.pressed,
            ]}
          >
            <Ionicons name="time-outline" size={18} color={colors.primary} />
            <AppText weight="semibold" numberOfLines={1} style={{ flex: 1 }}>
              {timeLabel}
            </AppText>
          </Pressable>
        )}
      </View>
      <CustomCalendarModal
        visible={!!mode}
        mode={mode || "date"}
        value={date}
        onCancel={() => setMode(null)}
        onConfirm={(next) => {
          setMode(null);
          if (next) onChange(next.toISOString());
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 10,
  },
  box: {
    flex: 1,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.85,
  },
});
