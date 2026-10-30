/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        background: "#000000",
        surface: "#333333",
        border: "#333333",
        "text-primary": "#F9F9F9",
        "text-secondary": "#A7A7A7",
        "text-muted": "#646464",
        "accent-primary": "#E85002",
        "accent-secondary": "#C1121F",
      },
      fontFamily: {
        sans: ["Poppins_400Regular", "sans-serif"],
        "sans-light": ["Poppins_300Light", "sans-serif"],
        "sans-medium": ["Poppins_500Medium", "sans-serif"],
        "sans-semibold": ["Poppins_600SemiBold", "sans-serif"],
        "sans-bold": ["Poppins_700Bold", "sans-serif"],
        "sans-extrabold": ["Poppins_800ExtraBold", "sans-serif"],
        "sans-black": ["Poppins_900Black", "sans-serif"],
        mono: ["Courier", "monospace"],
      },
    },
  },
  plugins: [],
};
