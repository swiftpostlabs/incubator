import type { Metadata } from 'next';
import ItemsView from '../components/items/ItemsView';

export const metadata: Metadata = { title: 'All gifts' };

export default function ItemsPage() {
  return <ItemsView />;
}
