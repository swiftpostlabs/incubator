import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import GiftTrackerClient from './GiftTrackerClient';

export const metadata: Metadata = {
  title: 'Gift Tracker | SwiftPost',
  description: 'Plan gifts, budgets, and who gets what, year by year.',
};

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export default function GiftTrackerPage() {
  return <GiftTrackerClient fontClassName={inter.variable} />;
}
