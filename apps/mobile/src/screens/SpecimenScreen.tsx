import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Host, Icon } from "@expo/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SEEKER_ZERO_GENOME_HEX, type GenomeInput, type OrganismHabitat } from "@spore/shared";

import { AppText } from "../components/AppText";
import { AUTH_LOGOUT_TOP_RESERVE } from "../components/AuthenticatedLogoutControl";
import { HabitatNote } from "../components/organism/HabitatNote";
import { OrganismRenderer } from "../components/organism/OrganismRenderer";
import { PrimaryButton } from "../components/PrimaryButton";
import { QuietAction } from "../components/QuietAction";
import {
  ORGANISM_SHARE_CARD_HEIGHT,
  ORGANISM_SHARE_CARD_WIDTH,
  OrganismShareCard,
} from "../components/share/OrganismShareCard";
import { tokens } from "../design/tokens";
import { useHabitatReading } from "../spore/useHabitatReading";
import { shareOrganismCard } from "../spore/shareOrganism";

const ORIGIN_LOCATION_ICON = Icon.select({
  ios: "location.viewfinder",
  android: import("@expo/material-symbols/my_location.xml"),
});

// Art direction in logical pixels; the flexible stage absorbs height changes.
const SPECIMEN_LAYOUT = {
  creatureScale: 1.08,
  creatureMaxSize: 560,
  metaTopRatio: 0.065,
  footerBottomRatio: 0.065,
  titleSize: 22,
  titleTracking: 5,
  actionWidth: "76%",
  actionMaxWidth: 360,
} as const;

export type SpecimenOrganism = {
  // API u64 values are decimal strings. Never convert identity to Number.
  organismNumber: string;
  generation: number;
  genome: GenomeInput;
  habitat?: OrganismHabitat;
};

export const canonicalOrigin: SpecimenOrganism = {
  organismNumber: "0",
  generation: 0,
  genome: SEEKER_ZERO_GENOME_HEX,
};

export function getSpecimenDesignation(organismNumber: string) {
  const isOrigin = /^0+$/.test(organismNumber);
  return isOrigin
    ? { title: "SEEKER ZERO", subtitle: "The first Seekerborne case." }
    : { title: "SEEKERBORNE", subtitle: "Descendant of Seeker Zero." };
}

function formatOutbreakSeasonLabel(seasonId: string) {
  const cleaned = seasonId.trim().replace(/[_-]+/g, " ");

  if (!cleaned) {
    return "OUTBREAK";
  }

  if (/^outbreak\b/i.test(cleaned)) {
    return cleaned.toUpperCase();
  }

  if (/^\d+$/.test(cleaned)) {
    return `OUTBREAK ${cleaned.padStart(2, "0")}`;
  }

  const numberedSeason = /^(?:season|outbreak)\s*0*(\d+)$/i.exec(cleaned);

  if (numberedSeason) {
    return `OUTBREAK ${numberedSeason[1].padStart(2, "0")}`;
  }

  return cleaned.toUpperCase();
}

function formatPoints(points: number) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(points);
}

export type SpecimenSporeState = "ready" | "active" | "cooldown";

export type SpecimenScreenProps = {
  organism?: SpecimenOrganism | null;
  outbreak?: {
    points: number;
    seasonId: string;
  } | null;
  previewOrigin?: boolean;
  onRelease?: () => void;
  onViewSpore?: () => void;
  onRecordBirthLocation?: () => void;
  birthLocationBusy?: boolean;
  busy?: boolean;
  canRelease?: boolean;
  canViewSpore?: boolean;
  releaseLabel?: string;
  sporeState?: SpecimenSporeState;
  sporeStatus?: string;
  error?: string | null;
};

// The static origin is only used by visual preview; production supplies a canonical account.
export function SpecimenScreen({
  organism,
  outbreak,
  previewOrigin = false,
  onRelease,
  onViewSpore,
  onRecordBirthLocation,
  birthLocationBusy = false,
  busy = false,
  canRelease = false,
  canViewSpore = false,
  releaseLabel = "RELEASE SPORE",
  sporeState = "ready",
  sporeStatus = "SPORE READY",
  error,
}: SpecimenScreenProps) {
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const shareCardRef = useRef<View>(null);
  const [shareCardReadyKey, setShareCardReadyKey] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const compact = height < 740;
  const horizontalScale = Math.min((width - insets.left - insets.right) / 390, 1.15);
  const topSpace = Math.max(
    insets.top + (compact ? 24 : height * SPECIMEN_LAYOUT.metaTopRatio),
    insets.top + AUTH_LOGOUT_TOP_RESERVE,
  );
  const bottomSpace = Math.max(8, compact ? 24 : Math.min(height * SPECIMEN_LAYOUT.footerBottomRatio, 64));
  const specimen = organism ?? (previewOrigin ? canonicalOrigin : null);
  const habitat = useHabitatReading(specimen?.organismNumber ?? "0", specimen?.habitat, true);
  const organismSize = Math.min(
    stageSize.width * SPECIMEN_LAYOUT.creatureScale,
    habitat ? stageSize.height * 1.42 : SPECIMEN_LAYOUT.creatureMaxSize,
    SPECIMEN_LAYOUT.creatureMaxSize,
  );
  const shareCardKey = specimen
    ? `${specimen.organismNumber}:${specimen.generation}:${String(specimen.genome)}`
    : null;
  const ready = sporeState === "ready";
  const showViewSpore = sporeState === "active" && canViewSpore;
  const actionLabel = busy
    ? showViewSpore
      ? "OPENING"
      : "RELEASING"
    : showViewSpore
      ? "VIEW SPORE"
      : releaseLabel;
  const actionDisabled = busy || (showViewSpore ? !canViewSpore : !canRelease);
  const actionPress = showViewSpore ? onViewSpore : onRelease;
  const shareDisabled = busy || sharing || shareCardReadyKey !== shareCardKey;
  const visibleError = shareError ?? error;
  const markShareCardReady = useCallback(() => {
    setShareCardReadyKey(shareCardKey);
  }, [shareCardKey]);

  useEffect(() => {
    setShareError(null);
  }, [shareCardKey]);

  async function handleShare() {
    if (!specimen || shareDisabled) {
      return;
    }

    setShareError(null);
    setSharing(true);

    try {
      await shareOrganismCard({
        cardRef: shareCardRef,
        generation: specimen.generation,
        organismNumber: specimen.organismNumber,
      });
    } catch (shareFailure) {
      if (__DEV__) {
        console.warn("[SPØR SHARE] Unable to share organism.", shareFailure);
      }
      setShareError("SHARING UNAVAILABLE");
    } finally {
      setSharing(false);
    }
  }

  if (!specimen) {
    return (
      <View
        style={[
          styles.screen,
          {
            paddingTop: topSpace,
            paddingLeft: insets.left,
            paddingRight: insets.right,
            paddingBottom: bottomSpace,
          },
        ]}
      >
        <View style={styles.emptyState}>
          <AppText style={[styles.identifier, styles.emptyLabel]} variant="metadata">
            SPECIMEN UNAVAILABLE
          </AppText>
          {visibleError ? <AppText style={styles.error}>{visibleError}</AppText> : null}
        </View>
      </View>
    );
  }

  const designation = getSpecimenDesignation(specimen.organismNumber);

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: topSpace,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: bottomSpace,
        },
      ]}
    >
      <View style={styles.metadata}>
        <AppText maxFontSizeMultiplier={1.2} style={styles.identifier} variant="metadata">
          GEN {specimen.generation} · #
          {specimen.organismNumber.padStart(6, "0")}
        </AppText>
        {outbreak ? (
          <AppText maxFontSizeMultiplier={1.2} style={styles.outbreak} variant="metadata">
            {formatOutbreakSeasonLabel(outbreak.seasonId)} · {formatPoints(outbreak.points)} PTS
          </AppText>
        ) : null}
      </View>

      <View
        style={styles.organismStage}
        onLayout={({ nativeEvent: { layout } }) => {
          setStageSize((previous) =>
            previous.width === layout.width && previous.height === layout.height
              ? previous
              : { width: layout.width, height: layout.height },
          );
        }}
      >
        {organismSize > 0 ? (
          <OrganismRenderer
            genome={specimen.genome}
            size={organismSize}
            observation={habitat?.state === "assigned" ? habitat.current : null}
          />
        ) : null}
      </View>

      <View style={[styles.footer, { gap: compact ? 20 : 28 }]}>
        <View style={styles.identity}>
          <AppText
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
            // adjustsFontSizeToFit
            style={[styles.name, {
              fontSize: SPECIMEN_LAYOUT.titleSize * horizontalScale,
              letterSpacing: SPECIMEN_LAYOUT.titleTracking * horizontalScale,
              paddingLeft: SPECIMEN_LAYOUT.titleTracking * horizontalScale,
            }]}
            variant="title"
          >
            {designation.title}
          </AppText>
          <AppText maxFontSizeMultiplier={1.2} numberOfLines={1} style={styles.subtitle} variant="metadata">
            {designation.subtitle}
          </AppText>
          <HabitatNote key={specimen.organismNumber} habitat={habitat} />
          {onRecordBirthLocation ? (
            <Pressable
              accessibilityLabel="Add origin location"
              accessibilityRole="button"
              accessibilityState={{ disabled: busy || birthLocationBusy }}
              disabled={busy || birthLocationBusy}
              onPress={onRecordBirthLocation}
              style={({ pressed }) => [
                styles.originAction,
                (busy || birthLocationBusy) && styles.originActionDisabled,
                pressed && styles.originActionPressed,
              ]}
            >
              <Host matchContents pointerEvents="none" style={styles.originIcon}>
                <Icon name={ORIGIN_LOCATION_ICON} color={tokens.postAuth.tertiary} size={14} />
              </Host>
              <AppText maxFontSizeMultiplier={1.2} style={styles.originLabel} variant="metadata">
                {birthLocationBusy ? "RECORDING LOCATION" : "ADD ORIGIN LOCATION"}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.readyRow}>
          <View style={[styles.readyDot, !ready && styles.readyDotInactive]} />
          <AppText
            maxFontSizeMultiplier={1.2}
            style={[styles.status, !ready && styles.statusInactive]}
            variant="metadata"
          >
            {sporeStatus}
          </AppText>
        </View>

        <View style={styles.action}>
          <PrimaryButton
            appearance="specimen"
            disabled={actionDisabled}
            label={actionLabel}
            loading={busy}
            loadingLabel={actionLabel}
            onPress={actionPress}
          />
          <QuietAction
            disabled={shareDisabled}
            label={sharing ? "SHARING" : "SHARE"}
            onPress={handleShare}
          />
          {visibleError ? <AppText style={styles.error}>{visibleError}</AppText> : null}
        </View>
      </View>

      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.shareCardCapture}
        pointerEvents="none"
      >
        <OrganismShareCard
          ref={shareCardRef}
          generation={specimen.generation}
          genome={specimen.genome}
          onOrganismReady={markShareCardReady}
          organismNumber={specimen.organismNumber}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  emptyState: {
    alignItems: "center",
    flex: 1,
    gap: tokens.spacing.md,
    justifyContent: "center",
    paddingHorizontal: tokens.spacing.xl,
  },
  metadata: {
    alignItems: "center",
    gap: 5,
    paddingHorizontal: tokens.spacing.xl,
    paddingBottom: tokens.spacing.sm,
  },
  identifier: {
    ...tokens.postAuth.smallText,
    includeFontPadding: false,
    color: tokens.postAuth.secondary,
    fontSize: 14,
    letterSpacing: 2.6,
    paddingLeft: 2.6,
    lineHeight: 16,
    textAlign: "center",
  },
  emptyLabel: {
    color: tokens.postAuth.primary,
    fontSize: 10,
    letterSpacing: 1.8,
    paddingLeft: 1.8,
  },
  outbreak: {
    ...tokens.postAuth.smallText,
    color: tokens.postAuth.tertiary,
    fontSize: 9,
    includeFontPadding: false,
    letterSpacing: 1.7,
    lineHeight: 13,
    paddingLeft: 1.7,
    textAlign: "center",
  },
  organismStage: {
    alignItems: "center",
    flex: 1,
    minHeight: 0,
    justifyContent: "center",
    overflow: "visible",
  },
  footer: {
    alignItems: "center",
    flexShrink: 0,
    paddingHorizontal: tokens.spacing.md,
    paddingTop: tokens.spacing.xs,
  },
  identity: {
    alignItems: "center",
    width: "100%",
    gap: 8,
  },
  name: {
    color: tokens.postAuth.primary,
    includeFontPadding: false,
    lineHeight: 33,
    textAlign: "center",
  },
  subtitle: {
    ...tokens.postAuth.smallText,
    includeFontPadding: false,
    color: tokens.postAuth.secondary,
    fontSize: 10,
    letterSpacing: 1.8,
    paddingLeft: 1.8,
    lineHeight: 16,
    textAlign: "center",
    textTransform: "uppercase",
  },
  originAction: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    marginBottom: -8,
    marginTop: -4,
    minHeight: 44,
    paddingHorizontal: tokens.spacing.lg,
  },
  originActionDisabled: {
    opacity: tokens.opacity.disabled,
  },
  originActionPressed: {
    opacity: tokens.opacity.muted,
  },
  originIcon: {
    height: 14,
    width: 14,
  },
  originLabel: {
    ...tokens.postAuth.smallText,
    color: tokens.postAuth.tertiary,
    fontSize: 10,
    letterSpacing: 1.2,
    lineHeight: 15,
    textAlign: "center",
  },
  readyRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: tokens.spacing.md,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  status: {
    ...tokens.postAuth.smallText,
    includeFontPadding: false,
    color: tokens.postAuth.primary,
    fontSize: 12,
    letterSpacing: 2.1,
    lineHeight: 17,
    textAlign: "center",
    flexShrink: 1,
  },
  statusInactive: {
    color: tokens.postAuth.secondary,
  },
  readyDot: {
    backgroundColor: "#a5f7ff",
    boxShadow: "0 0 6px 2px rgba(85, 221, 238, 0.32)",
    borderRadius: tokens.radii.full,
    height: 6,
    shadowColor: tokens.specimen.mint,
    shadowOffset: { height: 0, width: 0 },
    shadowOpacity: 0.36,
    shadowRadius: 6,
    width: 6,
  },
  readyDotInactive: {
    backgroundColor: "rgba(163, 171, 178, 0.34)",
    shadowOpacity: 0,
    boxShadow: "none",
  },
  action: {
    width: SPECIMEN_LAYOUT.actionWidth,
    maxWidth: SPECIMEN_LAYOUT.actionMaxWidth,
    gap: 8,
  },
  shareCardCapture: {
    height: ORGANISM_SHARE_CARD_HEIGHT,
    left: -1000,
    position: "absolute",
    top: 0,
    width: ORGANISM_SHARE_CARD_WIDTH,
  },
  error: {
    ...tokens.postAuth.smallText,
    color: tokens.postAuth.primary,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
