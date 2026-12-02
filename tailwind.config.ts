import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cq: {
          bg: "#11131A",
          surface: "#1A1D27",
          border: "#282C3A",
          red: "#FF3B3B",
          green: "#10B981",
          amber: "#F59E0B",
          text: "#F8FAFC",
          muted: "#94A3B8",
        },
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        "red-glow": "0 0 0 4px rgba(255, 59, 59, 0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
