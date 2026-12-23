import test from 'node:test';
import assert from 'node:assert/strict';
import { computeJoystickDeadzoneRatio } from './haptics';
import {
  clampButtonPlacement,
  classifyViewportDevice,
  computeCompactTouchLayout,
  getDefaultControlPlacements,
  MAX_CUSTOM_BUTTON_SCALE,
  MIN_CUSTOM_BUTTON_SCALE,
  resolveControlRect,
  sanitizeCustomTouchLayout,
  type ButtonOffset,
} from './touchLayout';

function circleGapPx(
  a: ButtonOffset & { size: number },
  b: ButtonOffset & { size: number },
): number {
  const ax = a.rightPx + a.size / 2;
  const ay = a.bottomPx + a.size / 2;
  const bx = b.rightPx + b.size / 2;
  const by = b.bottomPx + b.size / 2;
  return Math.hypot(ax - bx, ay - by) - (a.size / 2 + b.size / 2);
}

test('classifyViewportDevice identifies small phone, large phone, tablet, and desktop', () => {
  assert.equal(classifyViewportDevice(667, 375), 'small_phone');
  assert.equal(classifyViewportDevice(375, 667), 'small_phone');
  assert.equal(classifyViewportDevice(844, 390), 'large_phone');
  assert.equal(classifyViewportDevice(915, 412), 'large_phone');
  assert.equal(classifyViewportDevice(1024, 768), 'tablet');
  assert.equal(classifyViewportDevice(1440, 900), 'desktop');
});

test('default circular button sizes target compact 46-54 CSS px range across screen sizes', () => {
  const small = computeCompactTouchLayout({
    viewportWidth: 667,
    viewportHeight: 375,
    userScale: 1,
    margin: 'normal',
  });
  const large = computeCompactTouchLayout({
    viewportWidth: 844,
    viewportHeight: 390,
    userScale: 1,
    margin: 'normal',
  });
  const tablet = computeCompactTouchLayout({
    viewportWidth: 1024,
    viewportHeight: 768,
    userScale: 1,
    margin: 'normal',
  });
  const desktop = computeCompactTouchLayout({
    viewportWidth: 1440,
    viewportHeight: 900,
    userScale: 1,
    margin: 'normal',
  });

  assert.equal(small.buttonSizePx, 46);
  assert.equal(large.buttonSizePx, 48);
  assert.equal(tablet.buttonSizePx, 52);
  assert.equal(desktop.buttonSizePx, 54);

  // Jump anchor stays within 50-60 CSS px across standard devices; secondary abilities stay compact
  assert.ok(small.jumpButtonSizePx >= 50 && small.jumpButtonSizePx <= 60);
  assert.ok(large.jumpButtonSizePx >= 52 && large.jumpButtonSizePx <= 60);
  assert.ok(desktop.jumpButtonSizePx <= 60);
  assert.ok(large.secondaryButtonSizePx >= 42 && large.secondaryButtonSizePx < large.buttonSizePx);
  assert.ok(small.hitPaddingPx >= 6 && large.hitPaddingPx >= 6);
  assert.ok(small.leftHitGapPx >= 4 && large.leftHitGapPx >= 4);
});

test('thumb-arc right-hand visual circles and invisible hitboxes never overlap at any viewport size or user scale', () => {
  const viewports = [
    [568, 320],
    [640, 360],
    [667, 375],
    [844, 390],
    [915, 412],
    [1024, 768],
    [1440, 900],
  ];
  const scales = [0.8, 1.0, 1.2];

  for (const [w, h] of viewports) {
    for (const userScale of scales) {
      const layout = computeCompactTouchLayout({
        viewportWidth: w,
        viewportHeight: h,
        userScale,
        margin: 'normal',
      });

      const circles = [
        { ...layout.jumpOffset, size: layout.jumpButtonSizePx },
        { ...layout.attackOffset, size: layout.buttonSizePx },
        { ...layout.dashOffset, size: layout.secondaryButtonSizePx },
        { ...layout.specialOffset, size: layout.secondaryButtonSizePx },
      ];

      for (let i = 0; i < circles.length; i += 1) {
        for (let j = i + 1; j < circles.length; j += 1) {
          const visualGap = circleGapPx(circles[i], circles[j]);
          assert.ok(
            visualGap >= 10,
            `Visual crowding on ${w}x${h} scale=${userScale}: pair (${i},${j}) gap=${visualGap.toFixed(1)}px`,
          );

          const hitA = {
            rightPx: circles[i].rightPx - layout.hitPaddingPx,
            bottomPx: circles[i].bottomPx - layout.hitPaddingPx,
            size: circles[i].size + layout.hitPaddingPx * 2,
          };
          const hitB = {
            rightPx: circles[j].rightPx - layout.hitPaddingPx,
            bottomPx: circles[j].bottomPx - layout.hitPaddingPx,
            size: circles[j].size + layout.hitPaddingPx * 2,
          };
          const hitGap = circleGapPx(hitA, hitB);
          assert.ok(
            hitGap >= 2.5,
            `Hitbox overlap on ${w}x${h} scale=${userScale}: pair (${i},${j}) hitGap=${hitGap.toFixed(1)}px`,
          );
        }
      }

      assert.ok(
        layout.viewportCoverageRatio < 0.1,
        `Controls occupy too much screen on ${w}x${h}: ratio=${layout.viewportCoverageRatio}`,
      );
    }
  }
});

test('margin presets and ultra-short landscape trim scale predictably', () => {
  const compact = computeCompactTouchLayout({
    viewportWidth: 844,
    viewportHeight: 390,
    userScale: 1,
    margin: 'compact',
  });
  const normal = computeCompactTouchLayout({
    viewportWidth: 844,
    viewportHeight: 390,
    userScale: 1,
    margin: 'normal',
  });
  const wide = computeCompactTouchLayout({
    viewportWidth: 844,
    viewportHeight: 390,
    userScale: 1,
    margin: 'wide',
  });

  assert.ok(compact.clusterHeightPx < normal.clusterHeightPx);
  assert.ok(normal.clusterHeightPx < wide.clusterHeightPx);
  assert.match(compact.padBottomCss, /safe-area-inset-bottom/);

  const ultraShort = computeCompactTouchLayout({
    viewportWidth: 568,
    viewportHeight: 320,
    userScale: 1,
    margin: 'normal',
  });
  assert.ok(ultraShort.buttonSizePx >= 42 && ultraShort.buttonSizePx < 46);
  assert.ok(ultraShort.joystickSizePx >= 88 && ultraShort.joystickSizePx <= 112);
});

test('sanitizeCustomTouchLayout validates keys, clamps ranges, and drops malformed entries', () => {
  assert.equal(sanitizeCustomTouchLayout(null), undefined);
  assert.equal(sanitizeCustomTouchLayout(undefined), undefined);
  assert.equal(sanitizeCustomTouchLayout([]), undefined);
  assert.equal(sanitizeCustomTouchLayout({}), undefined);
  assert.equal(sanitizeCustomTouchLayout({ invalidKey: { xRatio: 0.5, yRatio: 0.5, scale: 1 } }), undefined);
  assert.equal(sanitizeCustomTouchLayout({ jump: { xRatio: Number.NaN, yRatio: 0.5, scale: 1 } }), undefined);

  const cleaned = sanitizeCustomTouchLayout({
    jump: { xRatio: -0.5, yRatio: 1.5, scale: 3.0 },
    attack: { xRatio: 0.72, yRatio: 0.81, scale: 0.2 },
    joystick: { xRatio: 0.14, yRatio: 0.78, scale: 1.25 },
    bogus: { xRatio: 0.5, yRatio: 0.5, scale: 1 },
  });

  assert.ok(cleaned);
  assert.deepEqual(cleaned.jump, {
    xRatio: 0.02,
    yRatio: 0.98,
    scale: MAX_CUSTOM_BUTTON_SCALE,
  });
  assert.deepEqual(cleaned.attack, {
    xRatio: 0.72,
    yRatio: 0.81,
    scale: MIN_CUSTOM_BUTTON_SCALE,
  });
  assert.deepEqual(cleaned.joystick, {
    xRatio: 0.14,
    yRatio: 0.78,
    scale: 1.25,
  });
  assert.equal('bogus' in cleaned, false);
});

test('clampButtonPlacement keeps full scaled circle inside viewport bounds and below top bar', () => {
  const vw = 800;
  const vh = 360;
  const baseSize = 54;
  const topReserve = 44;

  const topLeft = clampButtonPlacement({ xRatio: -0.2, yRatio: 0.01, scale: 1.5 }, baseSize, vw, vh, topReserve);
  const half = (baseSize * 1.5) / 2;
  assert.ok(topLeft.xRatio * vw >= half + 3.5);
  assert.ok(topLeft.yRatio * vh >= topReserve + half + 3.5);

  const bottomRight = clampButtonPlacement({ xRatio: 1.4, yRatio: 1.4, scale: 1.2 }, baseSize, vw, vh, topReserve);
  const halfBR = (baseSize * 1.2) / 2;
  assert.ok(bottomRight.xRatio * vw <= vw - halfBR - 3.5);
  assert.ok(bottomRight.yRatio * vh <= vh - halfBR - 3.5);
});

test('getDefaultControlPlacements and resolveControlRect preserve defaults and scale custom controls', () => {
  const vw = 800;
  const vh = 360;
  const layout = computeCompactTouchLayout({
    viewportWidth: vw,
    viewportHeight: vh,
    userScale: 1,
    margin: 'normal',
  });

  const defaults = getDefaultControlPlacements(layout, 'buttons', vw, vh);
  for (const id of ['left', 'right', 'joystick', 'jump', 'attack', 'dash', 'special'] as const) {
    assert.ok(defaults[id].xRatio > 0 && defaults[id].xRatio < 1);
    assert.ok(defaults[id].yRatio > 0 && defaults[id].yRatio < 1);
    assert.equal(defaults[id].scale, 1);
  }

  // Left should sit to the left of right; attack to the left of jump
  assert.ok(defaults.left.xRatio < defaults.right.xRatio);
  assert.ok(defaults.attack.xRatio < defaults.jump.xRatio);
  assert.ok(defaults.dash.yRatio < defaults.jump.yRatio);

  // Default resolveControlRect returns isCustom=false and matches base size
  const defJump = resolveControlRect('jump', layout, undefined, vw, vh, 'buttons');
  assert.equal(defJump.isCustom, false);
  assert.equal(defJump.sizePx, layout.jumpButtonSizePx);
  assert.equal(defJump.iconSizePx, layout.jumpIconSizePx);

  // Custom resolveControlRect returns scaled diameter, icon, and joystick knob/radius
  const customJump = resolveControlRect(
    'jump',
    layout,
    { jump: { xRatio: 0.65, yRatio: 0.55, scale: 1.4 } },
    vw,
    vh,
    'buttons',
  );
  assert.equal(customJump.isCustom, true);
  assert.equal(customJump.sizePx, Math.round(layout.jumpButtonSizePx * 1.4));
  assert.equal(customJump.iconSizePx, Math.round(layout.jumpIconSizePx * 1.4));
  assert.ok(Math.abs(customJump.centerX - 0.65 * vw) < 1);
  assert.ok(Math.abs(customJump.centerY - 0.55 * vh) < 1);

  const customJoy = resolveControlRect(
    'joystick',
    layout,
    { joystick: { xRatio: 0.25, yRatio: 0.62, scale: 1.2 } },
    vw,
    vh,
    'joystick',
  );
  assert.equal(customJoy.isCustom, true);
  assert.equal(customJoy.sizePx, Math.round(layout.joystickSizePx * 1.2));
  assert.equal(customJoy.knobSizePx, Math.round(layout.knobSizePx * 1.2));
  assert.equal(customJoy.joystickMaxRadiusPx, Math.round(layout.joystickMaxRadiusPx * 1.2));
});

test('computeJoystickDeadzoneRatio decreases deadzone smoothly as sensitivity increases', () => {
  const low = computeJoystickDeadzoneRatio(0.5);
  const normal = computeJoystickDeadzoneRatio(1.0);
  const high = computeJoystickDeadzoneRatio(1.5);
  assert.ok(low > normal && normal > high);
  assert.equal(low, 0.34);
  assert.equal(normal, 0.24);
  assert.equal(high, 0.14);
  assert.equal(computeJoystickDeadzoneRatio(99), high);
  assert.equal(computeJoystickDeadzoneRatio(-5), low);
});
