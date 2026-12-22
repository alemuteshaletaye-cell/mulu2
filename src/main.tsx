import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __ECMS_MOUNTED__?: boolean;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  window.__ECMS_MOUNTED__ = true;
  createRoot(rootEl).render(<App />);
}
