import type { Metadata } from "next";
import { Hind_Siliguri } from "next/font/google";
import { I18nProvider } from "@/components/I18nProvider";
import { PageMain } from "@/components/PageMain";
import { SiteHeader } from "@/components/SiteHeader";
import { ToastProvider } from "@/components/Toast";
import { getDictionary, getLang } from "@/lib/i18n/server";
import { themeInitScript } from "@/lib/theme";
import "./globals.css";

// One font for both languages: Hind Siliguri has Bengali and Latin letters.
const hind = Hind_Siliguri({
  variable: "--font-hind",
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Friendship Dream (FD)", template: "%s · Friendship Dream" },
  description: "Friendship Dream — an interest-free savings and investment samiti.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const lang = await getLang();

  return (
    <html
      lang={lang}
      className={`${hind.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <I18nProvider lang={lang} dictionary={getDictionary(lang)}>
          <ToastProvider>
            <SiteHeader />
            <PageMain>{children}</PageMain>
          </ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
