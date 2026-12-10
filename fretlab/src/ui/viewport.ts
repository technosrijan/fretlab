/**
 * iOS standalone fix. Launched from the Home Screen with a translucent status bar, iOS can report the window
 * one status-bar height short (about 59pt on an iPhone 15), so a 100%-tall layout stops early and the tab bar
 * floats above the home indicator. In standalone mode the app should fill the whole screen, so size it from
 * the screen itself. Elsewhere (Safari, desktop) the window height is right and nothing changes.
 *
 * --app-h   height the app should occupy
 * --app-gap how far that reaches past the reported window, for fixed elements anchored to the bottom
 */
const standalone = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function appHeight(): number {
  const inner = window.innerHeight;
  if (!standalone()) return inner;
  const portrait = window.innerHeight >= window.innerWidth;
  // iOS keeps screen.width/height in portrait terms whatever the orientation
  const full = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  // never stretch further than a status bar's worth: anything bigger means the keyboard or a split view
  return full - inner > 0 && full - inner <= 80 ? full : inner;
}

export function fitViewport() {
  const root = document.documentElement;
  const apply = () => {
    const h = appHeight();
    root.style.setProperty('--app-h', `${h}px`);
    root.style.setProperty('--app-gap', `${Math.max(0, h - window.innerHeight)}px`);
  };
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', () => setTimeout(apply, 250));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) apply(); });
}
