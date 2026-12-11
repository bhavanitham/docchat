import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: { ink: "#1b2a41", slate2: "#56637a", paper: "#edf0f4", sheet: "#fbfcfd", rule: "#cdd5df", mark: "#ffd84d", link: "#1f5fbf" },
    fontFamily: { sans: ["var(--font-ui)", "system-ui", "sans-serif"], serif: ["var(--font-read)", "Georgia", "serif"] },
  } },
} satisfies Config;
