/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        canvas: '#F6F4EF',
        surface: '#FFFFFF',
        sand: '#EDE9DF',
        borderwarm: '#E4DED2',
        ink: {
          DEFAULT: '#16211F',
          soft: '#4B5B57',
          muted: '#778580',
          sidebar: '#102320',
          sidebarHover: '#1A3430',
        },
        signal: {
          DEFAULT: '#EA580C',
          hover: '#C2410C',
          soft: '#FFF7ED',
        },
        highway: {
          DEFAULT: '#1D4ED8',
          soft: '#EFF6FF',
        },
        jade: {
          DEFAULT: '#059669',
          soft: '#ECFDF5',
        },
        marigold: {
          DEFAULT: '#D97706',
          soft: '#FFFBEB',
        },
        crimson: {
          DEFAULT: '#DC2626',
          soft: '#FEF2F2',
        },
        plum: {
          DEFAULT: '#7C3AED',
          soft: '#F5F3FF',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 35, 32, 0.04), 0 4px 16px -4px rgba(16, 35, 32, 0.06)',
        pop: '0 12px 32px -8px rgba(16, 35, 32, 0.16)',
      },
    },
  },
  plugins: [],
};
