/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/renderer/index.html",
    "./src/renderer/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'hypedrop-charcoal': '#0f1117',
        'hypedrop-emerald': '#10b981', // Standard emerald
        'hypedrop-blurple': '#5865F2',
      },
    },
  },
  plugins: [],
}
