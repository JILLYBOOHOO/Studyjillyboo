import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import 'katex/dist/katex.min.css';
import './index.css';
import {installApiFetchGuard} from './lib/installApiFetchGuard';

installApiFetchGuard();

createRoot(document.getElementById('root')!).render(<App />);
