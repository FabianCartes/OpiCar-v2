/** @type {import('tailwindcss').Config} */
module.exports = {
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
        mono: ["Courier", "monospace"],
      },
    },
  },
  plugins: [],
};
