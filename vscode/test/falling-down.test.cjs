'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { FallingDownAnimation, FallingKind } = require('../dist/falling-down');

test('insert fades in over 120ms with osu Out easing', () => {
  const animation = new FallingDownAnimation(FallingKind.Insert, 1000);
  const frame = animation.frame(1060, 20);
  assert.equal(frame.opacity, 0.75);
  assert.equal(frame.offsetY, 0);
  assert.equal(frame.done, false);
  assert.equal(animation.frame(1120, 20).done, true);
});

test('delete fades linearly and falls with InQuad over 200ms', () => {
  const animation = new FallingDownAnimation(FallingKind.Delete, 1000);
  const frame = animation.frame(1100, 20);
  assert.equal(frame.opacity, 0.5);
  assert.equal(frame.offsetY, 5);
  assert.equal(frame.done, false);
  assert.equal(animation.frame(1200, 20).done, true);
});
