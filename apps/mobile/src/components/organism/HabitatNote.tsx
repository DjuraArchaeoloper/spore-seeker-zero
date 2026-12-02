import { useEffect, useState } from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  COINGECKO_ATTRIBUTION_URL,
  geckoTerminalPoolUrl,
  habitatObservationState,
  habitatUsd,
  type HabitatObservation,
  type OrganismHabitat,
} from "@spore/shared";
import { AppText } from "../AppText";
import { tokens } from "../../design/tokens";

const formatTime = (reading: HabitatObservation) =>
  new Date(reading.observedAt).toLocaleString();

const metrics = [
  { label: "Pool reserve", value: (reading: HabitatObservation) => habitatUsd(reading.reserveUsd) },
  { label: "24h volume", value: (reading: HabitatObservation) => habitatUsd(reading.volume24hUsd) },
  { label: "24h swaps", value: (reading: HabitatObservation) => reading.transactions24h?.toLocaleString() ?? "—" },
  { label: "24h price movement", value: (reading: HabitatObservation) =>
    reading.priceMovement24hPct == null ? "—" : `${reading.priceMovement24hPct.toLocaleString(undefined, { maximumFractionDigits: 1 })}%` },
] as const;

export function HabitatNote({ habitat }: { habitat: OrganismHabitat | null }) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const insets = useSafeAreaInsets();
  const current = habitat?.state === "assigned" ? habitat.current : null;
  useEffect(() => {
    if (!current) return;
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 30_000);
    return () => clearInterval(timer);
  }, [current]);

  if (!habitat) return null;
  if (habitat.state !== "assigned") {
    return <AppText style={styles.note} variant="metadata">
      {habitat.state === "pending" ? "HABITAT DISCOVERY PENDING" : "HABITAT RECORD UNAVAILABLE"}
    </AppText>;
  }

  const state = habitatObservationState(habitat.current, now);
  const stateLabel = state === "observed" ? "RECENT READING" : state === "stale" ? "LAST KNOWN" : "AWAITING READING";
  const poolUrl = geckoTerminalPoolUrl(habitat.pool);
  const baselineLabel = habitat.baselineBasis === "discovery" ? "Discovery" : "Prior catalogue";

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Compare the initial and latest observation"
        accessibilityLabel={`Habitat ${habitat.pool.label}. ${stateLabel}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <AppText numberOfLines={1} style={styles.pool}>HABITAT · {habitat.pool.label}</AppText>
        <AppText variant="metadata" style={styles.note}>{stateLabel} · INSPECT</AppText>
      </Pressable>
      <Modal animationType="none" transparent visible={open} onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom) }]}>
            <ScrollView bounces={false} contentContainerStyle={styles.sheetContent}>
              <View style={styles.heading}>
                <AppText style={styles.note} variant="metadata">SOLANA HABITAT</AppText>
                <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.close}>
                  <AppText style={styles.link}>Close</AppText>
                </Pressable>
              </View>
              <AppText style={styles.title} variant="title">{habitat.pool.label}</AppText>
              <AppText style={styles.detail}>Backend-recorded association · {stateLabel.toLowerCase()}</AppText>
              <View style={styles.row}>
                <AppText style={styles.metricName}>Observation</AppText>
                <AppText style={styles.cell}>{baselineLabel}</AppText>
                <AppText style={styles.cell}>Latest</AppText>
              </View>
              {metrics.map(({ label, value }) => (
                <View key={label} style={styles.row}>
                  <AppText style={styles.metricName}>{label}</AppText>
                  <AppText style={styles.cell}>{value(habitat.baseline)}</AppText>
                  <AppText style={styles.cell}>{habitat.current ? value(habitat.current) : "—"}</AppText>
                </View>
              ))}
              <AppText style={styles.detail}>{baselineLabel} · {formatTime(habitat.baseline)}</AppText>
              <AppText style={styles.detail}>
                {habitat.current ? `Latest · ${formatTime(habitat.current)}` : "Latest observation unavailable"}
              </AppText>
              {poolUrl ? (
                <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(poolUrl).catch(() => {}); }}>
                  <AppText style={[styles.link, styles.attribution]}>View pool on GeckoTerminal</AppText>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(COINGECKO_ATTRIBUTION_URL).catch(() => {}); }}>
                <AppText style={[styles.link, styles.attribution]}>Data provided by CoinGecko</AppText>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { alignItems: "center", width: "90%", maxWidth: 360, minHeight: 44, justifyContent: "center", gap: 3 },
  pressed: { opacity: 0.65 },
  pool: { fontSize: 12, color: tokens.postAuth.secondary, textAlign: "center" },
  note: { fontSize: 9, letterSpacing: 0.85, color: tokens.postAuth.tertiary, textAlign: "center" },
  backdrop: { flex: 1, backgroundColor: "#000b", justifyContent: "flex-end" },
  sheet: { maxHeight: "84%", backgroundColor: "#071316", borderTopColor: "#345456", borderTopWidth: 1 },
  sheetContent: { paddingHorizontal: 22, paddingTop: 12, gap: 10 },
  heading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 19, color: tokens.postAuth.primary },
  close: { minHeight: 44, justifyContent: "center" },
  detail: { fontSize: 12, color: tokens.postAuth.tertiary },
  row: { flexDirection: "row", gap: 8, paddingVertical: 8, borderBottomColor: "#263639", borderBottomWidth: StyleSheet.hairlineWidth },
  metricName: { flex: 1.35, fontSize: 12, color: tokens.postAuth.secondary },
  cell: { flex: 1, textAlign: "right", fontSize: 12, color: tokens.postAuth.primary },
  link: { color: tokens.postAuth.primary, textDecorationLine: "underline" },
  attribution: { fontSize: 12, paddingVertical: 10 },
});
