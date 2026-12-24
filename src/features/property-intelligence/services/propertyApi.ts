/**
 * Data access layer for Property Intelligence.
 * Currently serves realistic mock data; set `VITE_PROPERTY_API_URL` to connect a real backend.
 */
import { MOCK_PROPERTY_DATASET } from '../dataset/mockData';
import type { PropertyDataset } from '../types';

const API_BASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env.VITE_PROPERTY_API_URL as string | undefined)
    : undefined;

export async function fetchPropertyDataset(): Promise<PropertyDataset> {
  if (API_BASE_URL && API_BASE_URL.trim().length > 0) {
    const res = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/api/property-intelligence/dataset`);
    if (!res.ok) {
      throw new Error(`Property API responded with ${res.status}`);
    }
    return (await res.json()) as PropertyDataset;
  }

  // Simulated micro-latency so loading states remain testable & smooth
  await new Promise((resolve) => setTimeout(resolve, 120));
  return MOCK_PROPERTY_DATASET;
}
