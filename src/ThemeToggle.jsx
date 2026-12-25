import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

// public/theme-init.js applies the theme before first paint; this keeps React in step with it.
const STORAGE_KEY = 'voyagehub-theme';

function currentTheme() {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme) {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    root.classList.add('theme-switching');
    window.setTimeout(() => root.classList.remove('theme-switching'), 400);
  }
  root.setAttribute('data-theme', theme);
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Private mode or storage disabled: the choice lasts for this page only.
  }
}

/** Follows the system theme until the user picks one; the pick is saved in localStorage. */
function useTheme() {
  const [theme, setTheme] = useState(currentTheme);
  useEffect(() => {
    // theme-init.js may switch the attribute when the system theme changes.
    const observer = new MutationObserver(() => setTheme(currentTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  const toggle = () => applyTheme(theme === 'dark' ? 'light' : 'dark');
  return [theme, toggle];
}

export function ThemeToggle({ className = '' }) {
  const [theme, toggle] = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" className={`icon-button theme-toggle ${className}`} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} onClick={toggle}>
      <span className="theme-toggle-icon" key={theme}>{theme === 'dark' ? <Moon size={17} /> : <Sun size={17} />}</span>
    </button>
  );
}
