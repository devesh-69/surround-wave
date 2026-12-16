import React from "react";

interface LogoProps {
  accentColor?: string;
  secondaryColor?: string;
  size?: number;
}

/**
 * Minimalist studio mark: clean charcoal squircle, crisp white surround arc,
 * and a single accent-colored acoustic pulse.
 */
export const SurroundWaveLogo: React.FC<LogoProps> = ({
  accentColor = "#d97706",
  size = 40,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Surround Wave"
    >
      <rect width="40" height="40" rx="11" fill="#18181b" />

      {/* Minimalist open surround ring */}
      <path
        d="M11.5 29.5A12.5 12.5 0 1 1 28.5 29.5"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.9"
      />

      {/* Clean 3-bar harmonic sound pulse */}
      <line x1="15.5" y1="18" x2="15.5" y2="24" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
      <line x1="20" y1="13.5" x2="20" y2="26.5" stroke={accentColor} strokeWidth="2.8" strokeLinecap="round" />
      <line x1="24.5" y1="17" x2="24.5" y2="23" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
};
