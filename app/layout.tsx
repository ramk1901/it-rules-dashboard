import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'IT Rules 2026 — Intelligence Dashboard',
  description:
    "Real-time tracking of India's IT (Intermediary Guidelines and Digital Media Ethics Code) Amendment Rules, 2026 - court rulings, government orders, takedown notices, and legal challenges.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Dark mode applied at root — consistent with dashboard/analytics aesthetic
    <html
      lang="en"
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground">{children}</body>
    </html>
  );
}
