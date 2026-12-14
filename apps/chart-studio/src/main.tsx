import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';

// ?a2ui opens the A2UI catalog gallery. It is loaded on demand: the renderer is not in the app's bundle.
const Gallery = lazy(() => import('./a2ui/Gallery'));
const showGallery = new URLSearchParams(location.search).has('a2ui');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {showGallery ? (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>
);
