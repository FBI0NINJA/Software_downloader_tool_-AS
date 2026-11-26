/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: { 950: '#070b1a', 900: '#0b1230', 800: '#111a40', 700: '#18235a' },
        electric: { DEFAULT: '#2f7bff', 400: '#5b9bff', 600: '#1f62dd' },
        violet: { accent: '#8b5cf6' }
      },
      boxShadow: { glow: '0 8px 30px rgba(47,123,255,.25)' },
      fontFamily: { sans: ['Segoe UI Variable', 'Segoe UI', 'Tahoma', 'system-ui', 'sans-serif'] }
    }
  },
  plugins: []
};
