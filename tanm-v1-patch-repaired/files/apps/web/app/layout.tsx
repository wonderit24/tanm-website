import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { SiteChrome } from "@/components/SiteChrome";
import { getSetting } from "@/lib/server";

export const metadata: Metadata = {
  title: "TANM | Teens Aflame Network Ministry",
  description:
    "Discover Teens Aflame Network Ministry - our ministries, events, stories, resources, and ways to connect, grow, serve, and partner.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const navigation = await getSetting<{ label: string; href: string }[]>("navigation");
  const footer = await getSetting<{ text?: string }>("footer");
  const contact = await getSetting<{ email?: string; phone?: string; address?: string }>("contact_info");
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          <SiteChrome navigation={navigation ?? undefined} footerText={footer?.text} contact={contact ?? undefined}>
            {children}
          </SiteChrome>
        </AuthProvider>
      </body>
    </html>
  );
}
