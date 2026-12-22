import React from 'react';

interface FgbcLogoProps {
  size?: number;
  animated?: boolean;
  className?: string;
}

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
      aria-label="የኢትዮጵያ ወንጌላዊት አማኞች ቤተክርስቲያን — የቦሌ አጥቢያ አርማ"
    >
      <circle cx="100" cy="100" r="92" fill="white" stroke="#1B6CA8" strokeWidth="5.5" />
      <path
        className={animated ? 'svg-dove' : undefined}
        d="M63 108V91C50 93 36 86 26 73C41 72 52 66 59 54C57 44 63 35 73 35C79 35 84 38 87 42L95 43L88 49C88 57 93 64 103 66C112 68 122 65 130 60"
        stroke="#1B6CA8"
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className={animated ? 'svg-dove' : undefined}
        d="M75 91V106"
        stroke="#1B6CA8"
        strokeWidth="4.8"
        strokeLinecap="round"
      />
      <circle cx="72" cy="44" r="3.2" fill="#1B6CA8" />
      <path
        d="M46 112C63 104 83 106 100 116C117 106 137 104 154 112V156C137 148 117 150 100 158C83 150 63 148 46 156V112Z"
        fill="white"
        stroke="#1B6CA8"
        strokeWidth="4.8"
        strokeLinejoin="round"
      />
      <path d="M100 116V158" stroke="#1B6CA8" strokeWidth="4.2" />
      <path
        d="M132 24H146V64H180V78H146V172H132V78H98V64H132V24Z"
        fill="#D14B72"
      />
    </svg>
  );
};
