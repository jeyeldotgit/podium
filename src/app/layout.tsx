import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
export const metadata = {
  title: "Podium — Presentation Studio",
  description: "Learn, create and rehearse your presentation with Podium.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
