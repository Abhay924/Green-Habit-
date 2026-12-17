/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        emeraldGlow: '#10b981',
        obsidian: '#060d0b',
      },
    },
  },
  plugins: [],
};
