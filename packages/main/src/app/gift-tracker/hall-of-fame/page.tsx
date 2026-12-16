import type { Metadata } from 'next';
import HallOfFameView from '../components/statistics/HallOfFameView';

export const metadata: Metadata = { title: 'Hall of Fame' };

export default function HallOfFamePage() {
  return <HallOfFameView />;
}
