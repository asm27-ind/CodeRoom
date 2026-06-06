/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}", // Dynamic pattern to scan all react files
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};
