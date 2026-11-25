/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        'accent': '#16A34A',
        'success': '#15803D',
        'warning': '#D97706',
        'error': '#DC2626',
        'mint-surface': '#F0FDF4',
        'sage-tint': '#DCFCE7',
        'light-primary': '#15803D',
        'light-on-primary': '#FFFFFF',
        'light-surface': '#FFFFFF',
        'light-on-surface': '#0F172A',
        'light-surface-container': '#F8FAFC',
        'light-surface-container-low': '#F1F5F9',
        'light-outline': '#CBD5E1',
      },
      borderRadius: {
        'sm': '6px',
        'DEFAULT': '12px',
        'md': '16px',
        'lg': '20px',
        'xl': '28px',
        'full': '9999px',
      },
      fontFamily: {
        'sans': ['"Noto Sans KR"', '"Instrument Sans"', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
