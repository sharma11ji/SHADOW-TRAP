import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyViewportDevice,
  computeCompactTouchLayout,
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

test('default circular button sizes target compact 52-64 CSS px range across screen sizes', () => {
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

  assert.equal(small.buttonSizePx, 52);
  assert.equal(large.buttonSizePx, 54);
  assert.equal(tablet.buttonSizePx, 56);
  assert.equal(desktop.buttonSizePx, 58);

  // Jump anchor stays within 52-64 CSS px across standard devices; secondary abilities stay compact
  assert.ok(small.jumpButtonSizePx >= 56 && small.jumpButtonSizePx <= 64);
  assert.ok(large.jumpButtonSizePx >= 56 && large.jumpButtonSizePx <= 64);
  assert.ok(desktop.jumpButtonSizePx <= 64);
  assert.ok(large.secondaryButtonSizePx >= 50 && large.secondaryButtonSizePx < large.buttonSizePx);
  assert.ok(small.hitPaddingPx >= 4 && large.hitPaddingPx >= 5);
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
  assert.ok(ultraShort.buttonSizePx >= 44 && ultraShort.buttonSizePx < 52);
  assert.ok(ultraShort.joystickSizePx >= 92 && ultraShort.joystickSizePx <= 120);
});
