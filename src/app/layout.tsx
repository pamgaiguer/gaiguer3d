import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gaiguer 3D | Gestão do ateliê",
  description: "Produtos, consignações e orçamentos do ateliê Gaiguer 3D.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>{children}</body>
    </html>
  );
}
