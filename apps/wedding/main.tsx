import React from 'react';
import { createRoot } from 'react-dom/client';
import { Home, RSVP } from './app/ui';
import { apiUrl } from './api';
import './app/globals.css';

if (location.pathname.includes('/check-in')) {
  location.replace(apiUrl('/check-in'));
} else {
  const App = location.pathname.includes('/rsvp') ? RSVP : Home;
  createRoot(document.getElementById('root')!).render(<App />);
}
