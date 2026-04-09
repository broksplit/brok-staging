/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
      },
      colors: {
        brok: {
          DEFAULT: '#1B5E37',
          hover: '#2E7D52',
          pale: '#E8F5EE',
          mid: '#4CAF7D',
          dark: '#0F1F17',
          border: '#2d4a38',
          surface: 'rgba(8, 22, 14, 0.35)',
          surface2: 'rgba(12, 28, 18, 0.5)',
          muted: '#8fb3a0',
          inverse: '#dfece6',
        },
        surface: {
          base: '#040a08',
          raised: '#0b1710',
          overlay: '#0f1e15',
          popover: '#142318',
          chrome: '#0a1610',
          input: '#060e0a',
        },
      },
      borderColor: {
        brok: {
          DEFAULT: '#1e3628',
          subtle: '#162a1e',
          focus: '#2a8f5c',
        },
      },
      accentColor: {
        brok: '#1B5E37',
      },
      boxShadow: {
        glass: '0 4px 28px -6px rgba(0, 0, 0, 0.55), inset 0 1px 0 0 rgba(255, 255, 255, 0.1)',
        'glass-lg': '0 12px 48px -12px rgba(0, 0, 0, 0.6), inset 0 1px 0 0 rgba(255, 255, 255, 0.12)',
      },
      backdropBlur: {
        glass: '28px',
        chrome: '40px',
      },
    },
  },
  plugins: [],
};
