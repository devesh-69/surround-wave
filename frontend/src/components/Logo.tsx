import React, { useId } from "react";

interface LogoProps {
  accentColor?: string;
  secondaryColor?: string;
  size?: number;
}

/**
 * Modern minimalist spatial-audio mark:
 * Clean concentric acoustic wave arcs with a smooth modern color-wheel gradient.
 */
export const SurroundWaveLogo: React.FC<LogoProps> = ({ size = 40 }) => {
  const uid = useId().replace(/:/g, "");
  const gradId = `sw-modern-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Surround Wave"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="6" x2="36" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="35%" stopColor="#ec4899" />
          <stop offset="70%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#06b6d4" />
        </linearGradient>
      </defs>

      {/* Clean rounded squircle */}
      <rect width="40" height="40" rx="11" fill="#18181b" />

      {/* Center acoustic node */}
      <circle cx="20" cy="20" r="3.2" fill={`url(#${gradId})`} />

      {/* Inner symmetric spatial wave arcs */}
      <path
        d="M14.2 14.2C11.3 17.4 11.3 22.6 14.2 25.8"
        stroke={`url(#${gradId})`}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M25.8 14.2C28.7 17.4 28.7 22.6 25.8 25.8"
        stroke={`url(#${gradId})`}
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      {/* Outer spatial wave arcs */}
      <path
        d="M9.8 10.5C5.4 15.8 5.4 24.2 9.8 29.5"
        stroke={`url(#${gradId})`}
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M30.2 10.5C34.6 15.8 34.6 24.2 30.2 29.5"
        stroke={`url(#${gradId})`}
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
};
