/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          start: '#7c3aed',
          end: '#2563eb',
        },
      },
      boxShadow: {
        xl2: '0 25px 50px -12px rgb(0 0 0 / 0.35)'
      },
    },
  },
  plugins: [],
};