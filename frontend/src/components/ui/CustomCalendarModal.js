import React, { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AppText from "./AppText";
import { colors, radius } from "../../theme/tokens";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export default function CustomCalendarModal({
  visible,
  mode = "date",
  value,
  maxDate = null,
  onConfirm,
  onCancel,
}) {
  const initial = useMemo(() => {
    const parsed = value ? new Date(value) : new Date();
    return Number.isFinite(parsed.getTime()) ? parsed : new Date();
  }, [value, visible]);

  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());
  const [selected, setSelected] = useState(initial);

  const [hour12, setHour12] = useState(() => {
    const h = initial.getHours() % 12;
    return h === 0 ? 12 : h;
  });
  const [minute, setMinute] = useState(initial.getMinutes());
  const [isPm, setIsPm] = useState(initial.getHours() >= 12);

  useEffect(() => {
    if (!visible) return;
    setViewYear(initial.getFullYear());
    setViewMonth(initial.getMonth());
    setSelected(initial);
    const h = initial.getHours();
    setHour12(h % 12 === 0 ? 12 : h % 12);
    setMinute(initial.getMinutes());
    setIsPm(h >= 12);
  }, [visible, initial]);

  const today = useMemo(() => startOfDay(new Date()), []);
  const maxDay = useMemo(() => (maxDate ? startOfDay(new Date(maxDate)) : null), [maxDate]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(new Date(viewYear, viewMonth, day));
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const confirmDate = () => {
    const out = new Date(initial);
    out.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    onConfirm?.(out);
  };

  const confirmTime = () => {
    const out = new Date(initial);
    let h24 = hour12 % 12;
    if (isPm) h24 += 12;
    out.setHours(h24, minute, 0, 0);
    onConfirm?.(out);
  };

  const stepHour = (delta) => {
    setHour12((prev) => ((prev - 1 + delta + 12) % 12) + 1);
  };

  const stepMinute = (delta) => {
    setMinute((prev) => (prev + delta + 60) % 60);
  };

  const setNowTime = () => {
    const now = new Date();
    const h = now.getHours();
    setHour12(h % 12 === 0 ? 12 : h % 12);
    setMinute(now.getMinutes());
    setIsPm(h >= 12);
  };

  return (
    <Modal
      visible={!!visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Pressable style={s.backdrop} onPress={onCancel}>
        <Pressable style={s.card} onPress={(e) => e.stopPropagation?.()}>
          {mode === "time" ? (
            <>
              <View style={s.header}>
                <AppText style={s.headerTitle}>Select time</AppText>
                <Pressable onPress={onCancel} style={s.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
                  <Ionicons name="close" size={20} color={colors.text} />
                </Pressable>
              </View>

              <View style={s.timeBody}>
                <View style={s.stepperCol}>
                  <Pressable onPress={() => stepHour(1)} style={s.stepBtn}>
                    <Ionicons name="chevron-up" size={20} color={colors.primary} />
                  </Pressable>
                  <View style={s.timeBox}>
                    <AppText style={s.timeNum}>{String(hour12).padStart(2, "0")}</AppText>
                  </View>
                  <Pressable onPress={() => stepHour(-1)} style={s.stepBtn}>
                    <Ionicons name="chevron-down" size={20} color={colors.primary} />
                  </Pressable>
                </View>

                <AppText style={s.colon}>:</AppText>

                <View style={s.stepperCol}>
                  <Pressable onPress={() => stepMinute(1)} style={s.stepBtn}>
                    <Ionicons name="chevron-up" size={20} color={colors.primary} />
                  </Pressable>
                  <View style={s.timeBox}>
                    <AppText style={s.timeNum}>{String(minute).padStart(2, "0")}</AppText>
                  </View>
                  <Pressable onPress={() => stepMinute(-1)} style={s.stepBtn}>
                    <Ionicons name="chevron-down" size={20} color={colors.primary} />
                  </Pressable>
                </View>

                <View style={s.ampmCol}>
                  <Pressable
                    onPress={() => setIsPm(false)}
                    style={[s.ampmBtn, !isPm && s.ampmBtnActive]}
                  >
                    <AppText weight="bold" color={!isPm ? colors.white : colors.text}>AM</AppText>
                  </Pressable>
                  <Pressable
                    onPress={() => setIsPm(true)}
                    style={[s.ampmBtn, isPm && s.ampmBtnActive]}
                  >
                    <AppText weight="bold" color={isPm ? colors.white : colors.text}>PM</AppText>
                  </Pressable>
                </View>
              </View>

              <View style={s.footer}>
                <Pressable onPress={setNowTime} style={s.ghostBtn}>
                  <AppText weight="semibold" color={colors.primary}>Now</AppText>
                </Pressable>
                <View style={s.footerRight}>
                  <Pressable onPress={onCancel} style={s.cancelBtn}>
                    <AppText weight="semibold" color={colors.textMuted}>Cancel</AppText>
                  </Pressable>
                  <Pressable onPress={confirmTime} style={s.confirmBtn}>
                    <AppText weight="bold" color={colors.white}>Confirm</AppText>
                  </Pressable>
                </View>
              </View>
            </>
          ) : (
            <>
              <View style={s.header}>
                <Pressable onPress={() => shiftMonth(-1)} style={s.navBtn} accessibilityRole="button" accessibilityLabel="Previous month">
                  <Ionicons name="chevron-back" size={20} color={colors.text} />
                </Pressable>
                <AppText style={s.headerTitle}>
                  {MONTHS[viewMonth]} {viewYear}
                </AppText>
                <Pressable onPress={() => shiftMonth(1)} style={s.navBtn} accessibilityRole="button" accessibilityLabel="Next month">
                  <Ionicons name="chevron-forward" size={20} color={colors.text} />
                </Pressable>
              </View>

              <View style={s.weekRow}>
                {WEEKDAYS.map((wd) => (
                  <View key={wd} style={s.weekCell}>
                    <AppText style={s.weekText}>{wd}</AppText>
                  </View>
                ))}
              </View>

              <View style={s.grid}>
                {calendarCells.map((cellDate, idx) => {
                  if (!cellDate) {
                    return <View key={`empty-${idx}`} style={s.dayCell} />;
                  }
                  const isDisabled = maxDay ? cellDate > maxDay : false;
                  const isSelected = sameDay(cellDate, selected);
                  const isToday = sameDay(cellDate, today);
                  return (
                    <Pressable
                      key={cellDate.toISOString()}
                      disabled={isDisabled}
                      onPress={() => setSelected(cellDate)}
                      style={[
                        s.dayCell,
                        isToday && !isSelected && s.dayToday,
                        isSelected && s.daySelected,
                        isDisabled && s.dayDisabled,
                      ]}
                    >
                      <AppText
                        style={[
                          s.dayText,
                          isSelected && s.dayTextSelected,
                          isToday && !isSelected && s.dayTextToday,
                          isDisabled && s.dayTextDisabled,
                        ]}
                      >
                        {cellDate.getDate()}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              <View style={s.footer}>
                <Pressable
                  onPress={() => {
                    const target = maxDay && today > maxDay ? maxDay : today;
                    setSelected(target);
                    setViewYear(target.getFullYear());
                    setViewMonth(target.getMonth());
                  }}
                  style={s.ghostBtn}
                >
                  <AppText weight="semibold" color={colors.primary}>Today</AppText>
                </Pressable>
                <View style={s.footerRight}>
                  <Pressable onPress={onCancel} style={s.cancelBtn}>
                    <AppText weight="semibold" color={colors.textMuted}>Cancel</AppText>
                  </Pressable>
                  <Pressable onPress={confirmDate} style={s.confirmBtn}>
                    <AppText weight="bold" color={colors.white}>Confirm</AppText>
                  </Pressable>
                </View>
              </View>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  card: {
    width: "100%",
    maxWidth: 370,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: "#0A1024",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 6,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.text,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  weekRow: {
    flexDirection: "row",
  },
  weekCell: {
    width: "14.2857%",
    alignItems: "center",
    paddingVertical: 4,
  },
  weekText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCell: {
    width: "14.2857%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
  },
  dayToday: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  daySelected: {
    backgroundColor: colors.primary,
  },
  dayDisabled: {
    opacity: 0.35,
  },
  dayText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
  dayTextToday: {
    color: colors.primary,
    fontWeight: "700",
  },
  dayTextSelected: {
    color: colors.white,
    fontWeight: "800",
  },
  dayTextDisabled: {
    color: colors.textMuted,
  },
  timeBody: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 8,
  },
  stepperCol: {
    alignItems: "center",
    gap: 6,
  },
  stepBtn: {
    width: 48,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.blueTint,
    alignItems: "center",
    justifyContent: "center",
  },
  timeBox: {
    width: 62,
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  timeNum: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.text,
  },
  colon: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.text,
  },
  ampmCol: {
    gap: 8,
    marginLeft: 6,
  },
  ampmBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  ampmBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  footerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ghostBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  confirmBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
});
