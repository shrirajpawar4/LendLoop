import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { appConfig } from "@/config/app.config";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow what you need. Lend what you don't.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider
          signInUrl={appConfig.clerk.signInUrl}
          signUpUrl={appConfig.clerk.signUpUrl}
        >
          <ConvexClientProvider>{children}</ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
