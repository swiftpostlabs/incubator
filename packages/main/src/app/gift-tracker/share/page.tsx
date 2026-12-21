import type { Metadata } from 'next';
import ShareView from '../components/share/ShareView';

export const metadata: Metadata = { title: 'Shared card' };

export default function SharePage() {
  return <ShareView />;
}
