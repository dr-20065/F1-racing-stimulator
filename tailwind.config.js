/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        charcoal: {
          950: '#0a0c10',
          900: '#10131a',
          850: '#141821',
          800: '#1a202c',
          700: '#252c3b',
        },
        apexred: {
          500: '#ef4444',
          600: '#e10600',
          700: '#b80500',
        },
      },
      fontFamily: {
        display: ['Chakra Petch', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
