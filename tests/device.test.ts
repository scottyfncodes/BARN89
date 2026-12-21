import { describe, expect, it } from 'vitest';
import { iosSafariTab } from '../src/core/device';

const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const SAFARI_IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
const CHROME_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 361.0.0.35.82';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

describe('Home Screen suggestion', () => {
  it('is for Safari on an iPhone or iPad, in a tab', () => {
    expect(iosSafariTab({ userAgent: SAFARI_IPHONE, maxTouchPoints: 5 }, false)).toBe(true);
    expect(iosSafariTab({ userAgent: SAFARI_IPAD, maxTouchPoints: 5 }, false)).toBe(true);
  });

  it('is not shown once it is already on the Home Screen', () => {
    expect(iosSafariTab({ userAgent: SAFARI_IPHONE, maxTouchPoints: 5, standalone: true }, false)).toBe(false);
    expect(iosSafariTab({ userAgent: SAFARI_IPHONE, maxTouchPoints: 5 }, true)).toBe(false);
  });

  it('is not shown where the steps would be different, or on a Mac or Android', () => {
    expect(iosSafariTab({ userAgent: CHROME_IPHONE, maxTouchPoints: 5 }, false)).toBe(false);
    expect(iosSafariTab({ userAgent: INSTAGRAM, maxTouchPoints: 5 }, false)).toBe(false);
    expect(iosSafariTab({ userAgent: SAFARI_IPAD, maxTouchPoints: 0 }, false)).toBe(false);
    expect(iosSafariTab({ userAgent: ANDROID, maxTouchPoints: 5 }, false)).toBe(false);
  });
});
