/**
 * Safari on an iPhone or iPad, in a browser tab rather than opened from the Home Screen. That's
 * where a website's saved data can be cleared after a stretch without a visit, so it's where
 * Barn 89 suggests a spot on the Home Screen. Other iOS browsers (Chrome, Firefox, in-app
 * browsers) put Add to Home Screen in different places, so the steps would be wrong there.
 */
export function iosSafariTab(nav: { userAgent: string; maxTouchPoints?: number; standalone?: boolean }, standaloneDisplay: boolean): boolean {
  const ua = nav.userAgent;
  // iPadOS asks for desktop sites and calls itself a Mac; the touch screen gives it away.
  const ios = /iPhone|iPod|iPad/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
  const safari = /Safari\//.test(ua) && /Version\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA\/|FBAN|FBAV|Instagram|Line\//.test(ua);
  return ios && safari && nav.standalone !== true && !standaloneDisplay;
}
