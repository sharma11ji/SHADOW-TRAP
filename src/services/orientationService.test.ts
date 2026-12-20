import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  attemptLandscapeOrientationLock,
  evaluateOrientationState,
  isMobileHandsetEnvironment,
  readRotatePromptDismissed,
  ROTATE_PROMPT_DISMISSED_KEY,
  writeRotatePromptDismissed,
} from './orientationService';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('orientationService', () => {
  it('detects mobile portrait phone and requests rotate overlay when not dismissed', () => {
    const res = evaluateOrientationState(
      {
        width: 390,
        height: 844,
        isTouchDevice: true,
        isStandalonePwa: false,
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
      },
      false,
    );
    assert.equal(res.isMobileHandset, true);
    assert.equal(res.isLandscape, false);
    assert.equal(res.shouldShowRotatePrompt, true);
  });

  it('hides rotate overlay when mobile phone is already in landscape', () => {
    const res = evaluateOrientationState(
      {
        width: 844,
        height: 390,
        isTouchDevice: true,
        isStandalonePwa: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
      },
      false,
    );
    assert.equal(res.isMobileHandset, true);
    assert.equal(res.isLandscape, true);
    assert.equal(res.shouldShowRotatePrompt, false);
  });

  it('respects session dismissal so unsupported browsers never see an endless prompt', () => {
    const storage = createMemoryStorage();
    assert.equal(readRotatePromptDismissed(storage), false);

    writeRotatePromptDismissed(true, storage);
    assert.equal(storage.getItem(ROTATE_PROMPT_DISMISSED_KEY), '1');
    assert.equal(readRotatePromptDismissed(storage), true);

    const res = evaluateOrientationState(
      {
        width: 375,
        height: 667,
        isTouchDevice: true,
        isStandalonePwa: false,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1',
      },
      readRotatePromptDismissed(storage),
    );
    assert.equal(res.shouldShowRotatePrompt, false);
  });

  it('does not show rotate prompt on desktop or large tablets', () => {
    const desktop = evaluateOrientationState(
      {
        width: 1440,
        height: 900,
        isTouchDevice: false,
        isStandalonePwa: false,
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/125.0.0.0 Safari/537.36',
      },
      false,
    );
    assert.equal(desktop.isMobileHandset, false);
    assert.equal(desktop.shouldShowRotatePrompt, false);

    const tabletPortrait = evaluateOrientationState(
      {
        width: 768,
        height: 1024,
        isTouchDevice: true,
        isStandalonePwa: false,
        userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/604.1',
      },
      false,
    );
    assert.equal(isMobileHandsetEnvironment({
      width: 768,
      height: 1024,
      isTouchDevice: true,
      isStandalonePwa: false,
      userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/604.1',
    }), false);
    assert.equal(tabletPortrait.shouldShowRotatePrompt, false);
  });

  it('locks landscape orientation via Screen Orientation API when supported', async () => {
    let lockedTo: string | null = null;
    const status = await attemptLandscapeOrientationLock({
      lock: async (mode) => {
        lockedTo = mode;
      },
    });
    assert.equal(status, 'locked');
    assert.equal(lockedTo, 'landscape');
  });

  it('handles unsupported or security-restricted Screen Orientation API gracefully', async () => {
    assert.equal(await attemptLandscapeOrientationLock(null), 'unsupported');
    assert.equal(await attemptLandscapeOrientationLock({}), 'unsupported');

    const notSupported = new Error('Orientation lock is not supported');
    notSupported.name = 'NotSupportedError';
    assert.equal(
      await attemptLandscapeOrientationLock({
        lock: async () => {
          throw notSupported;
        },
      }),
      'unsupported',
    );

    const securityErr = new Error('Fullscreen required');
    securityErr.name = 'SecurityError';
    assert.equal(
      await attemptLandscapeOrientationLock({
        lock: async () => {
          throw securityErr;
        },
      }),
      'denied',
    );
  });
});
