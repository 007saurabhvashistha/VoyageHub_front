import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import App from './App.jsx';
import { queryClient } from './queryClient.js';
import '@fontsource/manrope/latin.css';
import '@fontsource/source-sans-3/latin.css';
// Cascade order: tokens, then base and components, then skeletons and motion.
import './styles/tokens.css';
import './styles.css';
import './styles/skeleton.css';
import './styles/motion.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
