import { notFound } from 'next/navigation';
import { Dashboard } from './Dashboard';
export const dynamic = 'force-dynamic';
export default function DemoPage() {
  if (process.env.DEMO_MODE !== '1') notFound();
  return <Dashboard />;
}
