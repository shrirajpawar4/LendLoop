import type { ComponentProps } from "react";
import type { ClerkProvider } from "@clerk/nextjs";

type Appearance = NonNullable<ComponentProps<typeof ClerkProvider>["appearance"]>;

/** Clerk theming so the hosted sign-in/up components match the app (green primary, radius, Inter). */
export const clerkAppearance: Appearance = {
  variables: {
    colorPrimary: "#3b7656",
    colorPrimaryForeground: "#ffffff",
    colorForeground: "#1f1c18",
    colorMutedForeground: "#5a5349",
    colorBackground: "#ffffff",
    colorInput: "#ffffff",
    colorInputForeground: "#1f1c18",
    colorBorder: "#d3cbbd",
    colorDanger: "#b3402f",
    borderRadius: "0.625rem",
    fontFamily: "var(--font-inter), ui-sans-serif, system-ui, sans-serif",
    fontFamilyButtons: "var(--font-inter), ui-sans-serif, system-ui, sans-serif",
    fontSize: "1rem",
  },
  elements: {
    card: "shadow-md border border-line",
    // The page already has our own heading (AuthShell), so Clerk's duplicate title block is hidden.
    header: "!hidden",
    formButtonPrimary:
      "!bg-accent !bg-none !shadow-none !border-0 !ring-0 !outline-offset-2 hover:!bg-accent-hover normal-case text-base min-h-11 " +
      "before:!hidden after:!hidden",
    formFieldInput: "min-h-11 border-line-strong",
    socialButtonsBlockButton: "min-h-11 border-line-strong",
    footerActionLink: "text-accent-ink hover:text-accent",
  },
};
