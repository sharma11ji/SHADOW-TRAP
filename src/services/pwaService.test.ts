import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearInstallPromptDismissal,
  detectInstallGuidePlatform,
  detectStandaloneMode,
  getInstallGuideCopy,
  isInstallPromptDismissed,
  PWA_DISMISS_COOLDOWN_MS,
  recordInstallPromptDismissal,
  shouldShowAutoInstallBanner,
  shouldShowInstallControl,
  type StorageLike,
} from './pwaService';
import { createDefaultSave, sanitizeSaveData } from '../game/storage';
import { createSimulation, getParticleDensityScale, spawnParticles } from '../game/engine';
import { getLevel } from '../game/levels';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('PWA standalone detection recognizes standalone media query and iOS navigator.standalone', () => {
  const browserWin = {
    matchMedia: () => ({ matches: false }) as MediaQueryList,
    navigator: {} as Navigator,
  };
  assert.equal(detectStandaloneMode(browserWin), false);

  const standaloneWin = {
    matchMedia: (q: string) => ({ matches: q === '(display-mode: standalone)' }) as MediaQueryList,
    navigator: {} as Navigator,
  };
  assert.equal(detectStandaloneMode(standaloneWin), true);

  const iosStandaloneWin = {
    matchMedia: () => ({ matches: false }) as MediaQueryList,
    navigator: { standalone: true } as unknown as Navigator,
  };
  assert.equal(detectStandaloneMode(iosStandaloneWin), true);
});

test('PWA install prompt dismissal suppresses repeated auto-banners for cooldown and clears on install', () => {
  const storage = createMemoryStorage();
  let nowMs = 1_700_000_000_000;

  assert.equal(isInstallPromptDismissed(storage, nowMs), false);
  assert.equal(
    shouldShowAutoInstallBanner({
      isInstalled: false,
      isNativeAndroidWrapper: false,
      isInstallable: true,
      isDismissed: false,
    }),
    true,
  );

  recordInstallPromptDismissal(storage, nowMs);
  assert.equal(isInstallPromptDismissed(storage, nowMs + 60_000), true);
  assert.equal(
    shouldShowAutoInstallBanner({
      isInstalled: false,
      isNativeAndroidWrapper: false,
      isInstallable: true,
      isDismissed: true,
    }),
    false,
  );

  // Cooldown expires after 7 days
  assert.equal(isInstallPromptDismissed(storage, nowMs + PWA_DISMISS_COOLDOWN_MS + 1), false);

  // Clearing dismissal on successful install resets state cleanly
  recordInstallPromptDismissal(storage, nowMs);
  clearInstallPromptDismissal(storage);
  assert.equal(isInstallPromptDismissed(storage, nowMs), false);

  // Already-installed standalone PWA or native Android wrapper hides install button
  assert.equal(
    shouldShowInstallControl({ isInstalled: true, isNativeAndroidWrapper: false }),
    false,
  );
  assert.equal(
    shouldShowInstallControl({ isInstalled: false, isNativeAndroidWrapper: true }),
    false,
  );
  assert.equal(
    shouldShowInstallControl({ isInstalled: false, isNativeAndroidWrapper: false }),
    true,
  );
});

test('PWA platform install guide resolves tailored instructions for Android Chrome, iOS Safari, and Desktop', () => {
  assert.equal(
    detectInstallGuidePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15'),
    'ios_safari',
  );
  assert.equal(
    detectInstallGuidePlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36'),
    'android_chrome',
  );
  assert.equal(
    detectInstallGuidePlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Gecko/124.0 Firefox/124.0'),
    'android_browser',
  );
  assert.equal(
    detectInstallGuidePlatform('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36'),
    'desktop',
  );

  const iosCopy = getInstallGuideCopy('ios_safari');
  assert.ok(iosCopy.steps.some((s) => s.includes('Add to Home Screen')));
  const androidCopy = getInstallGuideCopy('android_chrome');
  assert.ok(androidCopy.steps.some((s) => s.includes('Install app')));
});

test('Particle density setting persists cleanly with legacy save compatibility and scales emitted particles', () => {
  const defaultSave = createDefaultSave();
  assert.equal(defaultSave.particleDensity, 'high');

  // Legacy saves without particleDensity keep all player progress and default to high
  const legacySanitized = sanitizeSaveData({
    unlockedLevel: 19,
    totalCoins: 1800,
    graphicsQuality: 'medium',
  });
  assert.equal(legacySanitized.unlockedLevel, 19);
  assert.equal(legacySanitized.totalCoins, 1800);
  assert.equal(legacySanitized.particleDensity, 'high');

  const lowSanitized = sanitizeSaveData({
    unlockedLevel: 19,
    particleDensity: 'low',
  });
  assert.equal(lowSanitized.particleDensity, 'low');

  assert.equal(getParticleDensityScale('low'), 0.35);
  assert.equal(getParticleDensityScale('medium'), 0.65);
  assert.equal(getParticleDensityScale('high'), 1.0);

  const lvl = getLevel(1);
  const simHigh = createSimulation(lvl, { graphicsQuality: 'high', particleDensity: 'high' });
  const simLow = createSimulation(lvl, { graphicsQuality: 'high', particleDensity: 'low' });

  spawnParticles(simHigh, 100, 100, 20, '#38BDF8', 40, 120);
  spawnParticles(simLow, 100, 100, 20, '#38BDF8', 40, 120);

  const activeHigh = simHigh.particles.filter((p) => p.active).length;
  const activeLow = simLow.particles.filter((p) => p.active).length;
  assert.equal(activeHigh, 20);
  assert.ok(activeLow < activeHigh && activeLow >= 1, `Expected low density (${activeLow}) < high (${activeHigh})`);
});
