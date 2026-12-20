import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './style.css';
import 'leaflet/dist/leaflet.css';

export const metadata: Metadata = {
  title: 'RouteSphere | Logistics workspace',
  description: 'Plan routes, coordinate dispatch, and follow shipments in a shared logistics workspace.',
};
export default function Layout({children}:{children:ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
