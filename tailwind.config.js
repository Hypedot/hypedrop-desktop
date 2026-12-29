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
        ink: '#060A1F',
        sheet: '#10173A',
        deep: 'rgba(2, 4, 18, 0.55)',
        well: 'rgba(2, 4, 18, 0.5)',
        panel: 'rgba(118, 142, 255, 0.07)',
        surface: 'rgba(118, 142, 255, 0.11)',
        raised: 'rgba(128, 150, 255, 0.19)',
        lift: 'rgba(138, 158, 255, 0.3)',
        line: 'rgba(138, 160, 255, 0.18)',
        chalk: '#F6F8FF',
        soft: '#BBC5EE',
        dim: '#A0ACDC',
        // ice: main actions. iris: what is selected or switched on. violet: the accent, used sparingly.
        ice: '#EAEEFF',
        iris: '#4361FF',
        violet: { 300: '#C3AEFF', 400: '#A98BFF' },
        signal: '#FF4D5E',
        party: '#7650F0',
        cyan: { 200: '#D3DCFF', 300: '#A9BAFF', 400: '#8AA0FF', 500: '#6984FF', 600: '#4361FF', 900: '#1B2560', 950: '#131A47' },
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
      backgroundImage: { beam: 'linear-gradient(90deg, #5B7BFF, #A98BFF)' },
      borderRadius: { lg: '11px', xl: '16px', '2xl': '22px', '3xl': '30px' },
    },
  },
  plugins: [],
}
