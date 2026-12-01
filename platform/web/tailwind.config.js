/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: {
    relative: true,
    files: [
      "./index.html",
      "./src/**/*.{js,ts,jsx,tsx}",
      "../../games/**/*.{js,ts,jsx,tsx}",
      "../../shared/**/*.{js,ts,jsx,tsx}"
    ],
  },
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-ui)']
      },
      colors: {
        appleGray: '#f5f5f7',
        appleDark: '#1d1d1f',
        appleBlue: '#007aff',
        appleGreen: '#34c759'
      }
    },
  },
  plugins: [],
}
