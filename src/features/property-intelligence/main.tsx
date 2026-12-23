import React from 'react';
import { createRoot } from 'react-dom/client';
import './property-intelligence.css';
import { PropertyIntelligenceApp } from './PropertyIntelligenceApp';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <PropertyIntelligenceApp />
    </React.StrictMode>,
  );
}
