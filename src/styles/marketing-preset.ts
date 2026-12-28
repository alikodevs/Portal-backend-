import type { Config } from "tailwindcss";

/**
 * Practice Portal public-site tokens (final design: "Both Sides" colouring).
 * Everything is namespaced with `pp-` so it merges into the existing
 * Lovable/shadcn Tailwind config without touching the app's own colours.
 */
export const ppPreset: Partial<Config> = {
  theme: {
    extend: {
      colors: {
        pp: {
          amber: "#FEB402", // logo gradient start
          flame: "#F36302", // logo gradient end, links and accents
          navy: "#061030", // firm side, primary buttons, footer
          navy2: "#192F53",
          card: "#0E1C44", // cards on navy
          steel: "#21325C", // borders on navy
          peach: "#FFF1E6", // client side, pricing band
          cream: "#FBF8F5", // tinted sections and tiles
          ink: "#10183A", // body text
          sub: "#5B6380", // secondary text
          mist: "#AEB8D3", // secondary text on navy
          line: "#F1EBE4", // borders on white and cream
          brown: "#3A1D05", // body text on orange
        },
      },
      fontFamily: {
        "pp-sans": ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
      },
      maxWidth: { "pp-page": "1280px" },
      borderRadius: { "pp-card": "26px", "pp-panel": "32px" },
      boxShadow: {
        "pp-nav": "0 22px 48px -26px rgba(6,16,48,.55)",
        "pp-float": "0 40px 70px -30px rgba(6,16,48,.6)",
        "pp-card": "0 30px 60px -30px rgba(6,16,48,.35)",
        "pp-event": "0 14px 30px -14px rgba(6,16,48,.35)",
        "pp-cta": "0 14px 30px -12px rgba(243,99,2,.7)",
      },
      keyframes: {
        "pp-rise": { "0%": { opacity: "0", transform: "translateY(16px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        "pp-fade": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
      },
      animation: {
        "pp-rise": "pp-rise .7s cubic-bezier(.2,.7,.2,1) both",
        "pp-fade": "pp-fade .15s ease-out both",
      },
    },
  },
};
