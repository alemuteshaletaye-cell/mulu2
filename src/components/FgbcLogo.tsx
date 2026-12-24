import React from 'react';

interface FgbcLogoProps {
  size?: number;
  animated?: boolean;
  className?: string;
}

/**
 * Official emblem of Ethiopian Full Gospel Believers' Church — Bole Local Church.
 * Faithfully matches the official circular logo: royal blue ring, graceful right-facing
 * dove perched above an open curved Bible, and overlapping magenta/pink cross.
 */
export const FgbcLogo: React.FC<FgbcLogoProps> = ({
  size = 40,
  animated = false,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ አርማ"
    >
      {/* Crisp circular badge with official royal blue ring */}
      <circle cx="100" cy="100" r="95" fill="#FFFFFF" stroke="#0E76BC" strokeWidth="4.2" />

      {/* Graceful white dove outlined in royal blue, facing right */}
      <g className={animated ? 'svg-dove' : undefined}>
        <path
          d="M58 104 L57 90 C54 84 49 76 46 69 C41 66 37 68 31 74 C24 81 18 88 15 92 C12 95 16 97 22 93 C28 89 34 83 39 79 C42 77 45 79 47 83 C49 87 50 94 50 105"
          fill="#FFFFFF"
          stroke="#0E76BC"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M72 103 L73 91 C77 86 83 80 87 74 C90 69 94 69 99 72 C106 76 116 83 128 86 L128 82 C119 76 116 64 109 55 C103 48 94 47 85 50 C80 52 77 50 75 46 C74 43 75 40 78 37 L86 33 C82 32 76 32 72 32 C66 28 59 29 56 35 C53 40 53 45 50 47 C46 50 38 48 31 53 C24 58 21 67 17 75 C14 82 11 88 15 92"
          fill="#FFFFFF"
          stroke="#0E76BC"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Clean inner body fill joining wings and perched legs smoothly */}
        <path
          d="M52 103 C53 96 58 92 63 92 C67 92 70 96 71 102"
          fill="#FFFFFF"
          stroke="#0E76BC"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        {/* Distinct eye dot */}
        <circle cx="67.5" cy="40.5" r="3.4" fill="#0E76BC" />
      </g>

      {/* Open curved Holy Bible (two arched pages + stacked bottom cover lines) */}
      <g>
        {/* Stacked page base / bottom edge */}
        <path
          d="M44 166 C62 159 83 160 100 168 C117 160 138 159 156 166 L156 171 C138 164 117 165 100 173 C83 165 62 164 44 171 Z"
          fill="#FFFFFF"
          stroke="#0E76BC"
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        <line x1="44" y1="171" x2="156" y2="171" stroke="#0E76BC" strokeWidth="3.4" strokeLinecap="round" />
        {/* Main open pages */}
        <path
          d="M44 113 C61 101 82 101 100 112 C118 101 139 101 156 113 V166 C139 157 118 157 100 167 C82 157 61 157 44 166 Z"
          fill="#FFFFFF"
          stroke="#0E76BC"
          strokeWidth="3.8"
          strokeLinejoin="round"
        />
        {/* Center spine */}
        <path d="M100 112 V167" stroke="#0E76BC" strokeWidth="3.4" strokeLinecap="round" />
      </g>

      {/* Bold overlapping magenta/pink Cross */}
      <path
        d="M129.5 23.5 H145.5 V62.5 H179.5 V78.5 H145.5 V176.5 H129.5 V78.5 H96.5 V62.5 H129.5 Z"
        fill="#DB437A"
      />
    </svg>
  );
};
