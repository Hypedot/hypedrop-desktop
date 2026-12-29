/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/renderer/index.html",
    "./src/renderer/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // Surfaces are glass: they let the ambient light behind the app through. Anything that must hide
      // what is under it (dialogs, menus) uses `sheet`.
      colors: {
        ink: '#0B1114',
        sheet: '#172024',
        deep: 'rgba(5, 9, 11, 0.42)',
        well: 'rgba(5, 9, 11, 0.36)',
        panel: 'rgba(255, 255, 255, 0.045)',
        surface: 'rgba(255, 255, 255, 0.065)',
        raised: 'rgba(255, 255, 255, 0.11)',
        lift: 'rgba(255, 255, 255, 0.17)',
        line: 'rgba(255, 255, 255, 0.08)',
        chalk: '#F2F6F5',
        soft: '#BAC6C7',
        dim: '#A0AEB0',
        ice: '#DDF5F1',
        signal: '#FF5D4A',
        party: '#5C62A8',
        cyan: { 200: '#C9F1EE', 300: '#9ADFDB', 400: '#7FD3CF', 500: '#63C2BF', 600: '#2F7D7B', 900: '#17403F', 950: '#0F2B2B' },
        amber: { 200: '#F9E2B4', 300: '#F2C879', 400: '#EDB95C', 500: '#E3A93F', 950: '#33260D' },
        emerald: { 300: '#9FE3BD', 400: '#7FD6A5', 500: '#56C088', 900: '#153B2A', 950: '#0F2A1E' },
        red: { 200: '#FFD0C9', 300: '#FFA99E', 400: '#FF8577', 500: '#FF5D4A', 900: '#4F1A13', 950: '#381210' },
      },
      fontFamily: {
        sans: ['"Mona Sans Variable"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        xs: ['13px', '19px'],
        '2xs': ['12px', '17px'],
      },
      borderRadius: { lg: '11px', xl: '16px', '2xl': '22px', '3xl': '30px' },
    },
  },
  plugins: [],
}
