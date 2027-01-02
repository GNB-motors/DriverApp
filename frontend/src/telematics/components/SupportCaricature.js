import React from 'react';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

/**
 * Friendly customer-care caricature with headset for the More tab support card.
 */
export default function SupportCaricature({ size = 68 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 80 80" fill="none">
      {/* Soft sky badge background */}
      <Circle cx="40" cy="40" r="38" fill="#EAEEFF" stroke="#C7D2FE" strokeWidth="2" />

      {/* Warm shoulders / collared support polo */}
      <Path
        d="M17 72C19 57.5 28.5 51 40 51C51.5 51 61 57.5 63 72"
        fill="#213EA7"
      />
      <Path d="M33 51L40 60L47 51" fill="#FFFFFF" />
      <Path d="M36 52L40 57L44 52" fill="#93C5FD" />

      {/* Neck */}
      <Rect x="35" y="42" width="10" height="11" rx="4" fill="#F2B892" />

      {/* Headset band over head */}
      <Path
        d="M21 37C21 24.5 29.5 16 40 16C50.5 16 59 24.5 59 37"
        stroke="#1E293B"
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* Ears */}
      <Circle cx="24" cy="36" r="4" fill="#E8A980" />
      <Circle cx="56" cy="36" r="4" fill="#E8A980" />

      {/* Face */}
      <Ellipse cx="40" cy="34" rx="15" ry="16" fill="#F6C3A0" />

      {/* Hair */}
      <Path
        d="M25 31C25 22 31.5 17 40 17C48.5 17 55 22 55 31C52 25.5 47 23.5 40 24.5C33 23.5 28 25.5 25 31Z"
        fill="#1E293B"
      />

      {/* Friendly eyes & eyebrows */}
      <Circle cx="34.5" cy="33.5" r="2" fill="#0F172A" />
      <Circle cx="45.5" cy="33.5" r="2" fill="#0F172A" />
      <Circle cx="35.1" cy="32.8" r="0.6" fill="#FFFFFF" />
      <Circle cx="46.1" cy="32.8" r="0.6" fill="#FFFFFF" />
      <Path
        d="M31.5 29.2C33 28 35.5 28 37 29.2"
        stroke="#1E293B"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <Path
        d="M43 29.2C44.5 28 47 28 48.5 29.2"
        stroke="#1E293B"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Subtle warm smile & cheeks */}
      <Circle cx="30" cy="38" r="2.2" fill="#F4A28C" opacity="0.55" />
      <Circle cx="50" cy="38" r="2.2" fill="#F4A28C" opacity="0.55" />
      <Path
        d="M35.5 40.5C37.2 42.8 42.8 42.8 44.5 40.5"
        stroke="#9A3412"
        strokeWidth="1.8"
        strokeLinecap="round"
      />

      {/* Headset earcups & boom mic */}
      <Rect x="18.5" y="30" width="6.5" height="12" rx="3.25" fill="#2563EB" />
      <Rect x="55" y="30" width="6.5" height="12" rx="3.25" fill="#2563EB" />
      <Path
        d="M22 41C23 45.5 28 46.5 34.5 45.5"
        stroke="#1E293B"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <Circle cx="35.5" cy="45.5" r="2.2" fill="#0F172A" />

      {/* Online support indicator dot */}
      <Circle cx="62" cy="18" r="6" fill="#16A34A" stroke="#FFFFFF" strokeWidth="2" />
    </Svg>
  );
}
