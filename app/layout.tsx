import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces";
import "./globals.css";
import Providers from "./providers";
import { Header } from "@/components/Header";

export const metadata = {
  title: "LendLoop | Community tool library",
  description: "Find and share tools with your neighbors.",
  icons: { icon: "/mark.svg" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <Header />
          <main id="main">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
