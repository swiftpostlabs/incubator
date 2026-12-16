import type { Metadata } from 'next';
import ReceivedView from '../components/received/ReceivedView';

export const metadata: Metadata = { title: 'Received' };

export default function ReceivedPage() {
  return <ReceivedView />;
}
