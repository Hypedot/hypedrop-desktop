/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/renderer/index.html",
    "./src/renderer/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // Surfaces are blue glass over the backdrop. Anything that must hide
      // what is under it (dialogs, menus) uses `sheet`.
      colors: {
        ink: '#050A28',
        sheet: '#0A1130',
        deep: 'rgba(2, 4, 18, 0.55)',
        well: 'rgba(2, 4, 18, 0.5)',
        panel: 'rgba(84, 112, 230, 0.07)',
        surface: 'rgba(84, 112, 230, 0.12)',
        raised: 'rgba(84, 112, 230, 0.23)',
        lift: 'rgba(92, 120, 235, 0.36)',
        line: 'rgba(100, 128, 235, 0.2)',
        chalk: '#F6F8FF',
        soft: '#BBC5EE',
        dim: '#A0ACDC',
        // ice: main actions. iris: what is selected or switched on. violet: the accent, used sparingly.
        ice: '#EAEEFF',
        iris: '#1C2D8F',
        violet: { 300: '#C3AEFF', 400: '#A98BFF' },
        signal: '#FF4D5E',
        party: '#4E35B0',
        cyan: { 200: '#D3DCFF', 300: '#A9BAFF', 400: '#8AA0FF', 500: '#6984FF', 600: '#1C2D8F', 900: '#111A4A', 950: '#0C1338' },
        amber: { 200: '#FFE3AB', 300: '#FFCB66', 400: '#FFBC42', 500: '#F0A527', 950: '#33260D' },
        emerald: { 300: '#7CF0B9', 400: '#4FE0A0', 500: '#25C785', 900: '#0C3D35', 950: '#0A2C2A' },
        red: { 200: '#FFD0D6', 300: '#FF9FAB', 400: '#FF7484', 500: '#FF4D5E', 900: '#56142F', 950: '#380F24' },
      },
      fontFamily: {
        sans: ['"Mona Sans Variable"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        xs: ['13px', '19px'],
        '2xs': ['12px', '17px'],
      },
      backgroundImage: { beam: 'linear-gradient(90deg, #3B55E0, #8464E0)' },
      // The letters of the name have no round corners, so the app has hardly any either.
      borderRadius: { md: '2px', lg: '3px', xl: '4px', '2xl': '5px', '3xl': '6px' },
    },
  },
  plugins: [],
}
