import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (
  import.meta.env.PROD &&
  window.location.hostname.endsWith('vercel.app') &&
  !document.querySelector('script[src="/_vercel/insights/script.js"]')
) {
  const analyticsScript = document.createElement('script');
  analyticsScript.defer = true;
  analyticsScript.src = '/_vercel/insights/script.js';
  document.head.appendChild(analyticsScript);
}

createRoot(document.getElementById('root')!).render(<App />);
