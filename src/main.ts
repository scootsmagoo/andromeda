import './ui/theme.css';
import { early } from './render/early';

// The whole game is a big thing to fetch and to read. What is on this page first is a line of text and a second pair of hands, which starts on the pictures meanwhile.
const loading = document.createElement('div');
loading.className = 'loading busy'; loading.textContent = 'Charting Andromeda';
document.body.append(loading);
early();
requestAnimationFrame(() => setTimeout(() => import('./boot').catch((e) => {
  console.error(e);
  loading.classList.remove('busy'); loading.textContent = 'Part of the game did not arrive. Check the connection and reload the page.';
}), 0));
