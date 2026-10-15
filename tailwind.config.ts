import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        surface: "var(--surface)",
        "surface-elevated": "var(--surface-elevated)",
        "surface-hover": "var(--surface-hover)",
        border: "var(--border)",
        "border-gold": "rgba(201, 168, 76, 0.25)",
        gold: {
          DEFAULT: "#C9A84C",
          light: "#E8C96A",
          lighter: "#F5DFA0",
          dark: "#8B6914",
          muted: "rgba(201, 168, 76, 0.15)",
        },
        text: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
        success: "#4CAF7D",
        danger: "#E05252",
        warning: "#E0A852",
      },
      fontFamily: {
        display: ["Georgia", "Playfair Display", "serif"],
        body: ["system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "slide-in-right": {
          "0%": { opacity: "0", transform: "translateX(20px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        "pulse-gold": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(201, 168, 76, 0.4)" },
          "50%": { boxShadow: "0 0 0 8px rgba(201, 168, 76, 0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.2s ease-out",
        "slide-in-right": "slide-in-right 0.3s ease-out",
        "pulse-gold": "pulse-gold 1.5s ease-in-out",
        shimmer: "shimmer 2s linear infinite",
      },
      boxShadow: {
        gold: "0 0 20px rgba(201, 168, 76, 0.2)",
        "gold-sm": "0 0 10px rgba(201, 168, 76, 0.15)",
        "inner-gold": "inset 0 1px 0 rgba(201, 168, 76, 0.1)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
