'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CaretModel, SELECTION } = require('../dist/caret-model');

test('caret uses a 60ms transition from the old line to the exact new caret', () => {
  let now = 1000;
  const model = new CaretModel(() => now);
  model.update({ position: { line: 7, character: 12 }, selection: false });
  model.update({ position: { line: 8, character: 2 }, selection: false });
  assert.deepEqual(model.frame(now).position, { line: 7, character: 12 });
  now += 30;
  const middle = model.frame(now).position;
  assert.equal(middle.line, 7.75);
  assert.equal(middle.character, 4.5);
  now += 30;
  const end = model.frame(now);
  assert.deepEqual(end.position, { line: 8, character: 2 });
  assert.equal(end.moved, true);
});

test('selection uses the osu width, colour and half opacity', () => {
  let now = 0;
  const model = new CaretModel(() => now);
  model.update({ position: { line: 4, character: 10 }, selection: true, selectionWidth: 20 });
  now = 30;
  assert.equal(model.frame(now).width, 16.875);
  now = 200;
  const frame = model.frame(now);
  assert.equal(frame.width, 21.5);
  assert.deepEqual(frame.color, SELECTION);
  assert.equal(frame.alpha, 0.5);
});

test('focus loss fades out for 200ms and focus restoration fades back in', () => {
  let now = 1000;
  const model = new CaretModel(() => now);
  model.update({ position: { line: 0, character: 1 }, selection: false, visible: true });
  model.update({ position: { line: 0, character: 1 }, selection: false, visible: false });
  now += 100;
  assert.equal(model.frame(now).visibility, 0.5);
  now += 100;
  assert.equal(model.frame(now).visibility, 0);
  model.update({ position: { line: 0, character: 1 }, selection: false, visible: true });
  now += 100;
  assert.equal(model.frame(now).visibility, 0.5);
});

test('reduced motion preserves target state without a moving caret or pulse', () => {
  const model = new CaretModel(() => 100);
  model.update({ position: { line: 1, character: 4 }, selection: false });
  model.update({ position: { line: 2, character: 0 }, selection: false });
  const frame = model.frame(100, true);
  assert.deepEqual(frame.position, { line: 2, character: 0 });
  assert.equal(frame.alpha, 0.55);
});
