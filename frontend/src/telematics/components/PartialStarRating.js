import React, { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, Path, Rect } from 'react-native-svg';
import { R } from '../theme/redesignTheme';

// 24x24 star silhouette path (1.5..22.5 bounds for crisp partial horizontal fill)
const STAR_PATH =
  'M12 2.4l2.92 6.07 6.68.92-4.88 4.68 1.2 6.64L12 17.52l-5.92 3.19 1.2-6.64L2.4 9.39l6.68-.92L12 2.4z';

/**
 * Single proportional star rating pill/inline badge.
 * Fills exact percentage of the single star (e.g. 4.3/5 => 86% of the star filled).
 */
export function PartialStarRating({
  score = null,
  maxScore = 100,
  size = 16,
  fillColor = R.blue,
  emptyColor = '#D5DBE7',
  showEmptyLabel = true,
  compact = false,
}) {
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const numericScore = Number(score);
  const hasScore = score !== null && score !== undefined && Number.isFinite(numericScore);
  const outOfFive = hasScore
    ? Math.max(0, Math.min(5, maxScore === 5 ? numericScore : (numericScore / 100) * 5))
    : 0;
  const fillPercent = hasScore ? Math.max(0, Math.min(100, (outOfFive / 5) * 100)) : 0;
  // Map 0..100% into the visual star bounding box [2.4 .. 21.6] out of 24 so tiny/large ratings stay exact visually
  const clipWidth = hasScore ? 2.4 + (19.2 * fillPercent) / 100 : 0;

  return (
    <View style={[styles.wrap, compact ? styles.wrapCompact : null]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Defs>
          <ClipPath id={`star-clip-${clipId}`}>
            <Rect x="0" y="0" width={clipWidth} height="24" />
          </ClipPath>
        </Defs>
        {/* Base outline / unfilled star */}
        <Path d={STAR_PATH} fill={emptyColor} />
        {/* Proportional filled overlay */}
        {clipWidth > 0 ? (
          <Path d={STAR_PATH} fill={fillColor} clipPath={`url(#star-clip-${clipId})`} />
        ) : null}
      </Svg>
      {hasScore ? (
        <View style={styles.textGroup}>
          <Text style={styles.ratingValue}>{outOfFive.toFixed(1)}</Text>
          {!compact ? <Text style={styles.ratingOutOf}>/5</Text> : null}
        </View>
      ) : showEmptyLabel ? (
        <Text style={styles.emptyLabel}>Unrated</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: R.blueTint,
  },
  wrapCompact: {
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  textGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  ratingValue: {
    fontSize: 13,
    fontWeight: '800',
    color: R.blueDark,
    fontVariant: ['tabular-nums'],
  },
  ratingOutOf: {
    fontSize: 11,
    fontWeight: '600',
    color: R.muted,
    marginLeft: 1,
  },
  emptyLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: R.muted,
  },
});

export default PartialStarRating;
