import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import GiftTrackerShell from './GiftTrackerShell';

export const metadata: Metadata = {
  title: {
    default: 'Gift Tracker | SwiftPost',
    template: '%s | Gift Tracker | SwiftPost',
  },
  description: 'Plan gifts, budgets, and who gets what, year by year.',
};

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

interface Props {
  children: React.ReactNode;
}

export default function GiftTrackerLayout({ children }: Props) {
  return (
    <GiftTrackerShell
      fontClassName={inter.variable}
      fontFamily={inter.style.fontFamily}
    >
      {children}
    </GiftTrackerShell>
  );
}
