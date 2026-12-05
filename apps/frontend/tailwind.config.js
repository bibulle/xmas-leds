const { join } = require('path');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [join(__dirname, 'src/**/!(*.stories|*.spec).{ts,html}')],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        title: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
    // palette of the « régie lumière » theme (#87)
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      white: '#ffffff',
      black: '#000000',
      bg: '#0B0F14',
      sidebar: '#0F141B',
      surface: { DEFAULT: '#141A22', 2: '#1B2330' },
      line: { DEFAULT: '#1E2632', strong: '#253041' },
      ink: { DEFAULT: '#E6EAF0', muted: '#9AA6B5', soft: '#A9B4C2' },
      accent: { DEFAULT: '#F2B544', hover: '#FFD27A', on: '#1A1305' },
      ok: '#3FB97F',
      danger: '#FF6F6F',
      // old names, still used by some pages until they are redone
      primary: { light: '#FFD27A', default: '#F2B544', dark: '#C98C2F' },
      secondary: { light: '#8BDAB3', default: '#3FB97F', dark: '#3FB97F' },
      neutral: { light: '#253041', default: '#9AA6B5', dark: '#A9B4C2' },
    },
  },
  plugins: [],
};
