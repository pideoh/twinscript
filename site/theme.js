// The website's light and dark theme. The site follows the system setting; the button in the
// header switches to the other theme and the choice is remembered in this browser. Loaded in
// <head> without defer, so that a remembered theme is set before the page is drawn. The button's
// labels are in the page (data-to-dark, data-to-light), in the page's language. Without
// JavaScript the button stays hidden and the system setting applies.

const root = document.documentElement;
const KEY = 'twinscript-site-theme';
const system = matchMedia('(prefers-color-scheme: dark)');

try {
  const saved = localStorage.getItem(KEY);
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
} catch {
  // Storage can be blocked; the system setting applies.
}

const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : system.matches);

document.addEventListener('DOMContentLoaded', () => {
  const button = document.getElementById('theme');
  if (!button) return;
  const show = () => {
    const dark = isDark();
    const label = dark ? button.dataset.toLight : button.dataset.toDark;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.querySelector('.icon-sun').hidden = !dark;
    button.querySelector('.icon-moon').hidden = dark;
  };
  button.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try {
      localStorage.setItem(KEY, root.dataset.theme);
    } catch {
      // Not remembered; the choice lasts until the page is left.
    }
    show();
  });
  system.addEventListener('change', show);
  show();
  button.hidden = false;
});
