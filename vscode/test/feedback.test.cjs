'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { FeedbackType } = require('../dist/samples');
const {
  classifyDocumentChanges,
  SelectionFeedbackTracker,
  FeedbackSequencer,
} = require('../dist/feedback');

test('typing uses one of the four original samples', () => {
  const result = classifyDocumentChanges([{ text: 'a', rangeLength: 0 }], () => 0.5);
  assert.equal(result.type, FeedbackType.Add);
  assert.equal(result.sample, 'Keyboard/key-press-3.mp3');
});

test('uppercase and newline have distinct original samples', () => {
  assert.equal(classifyDocumentChanges([{ text: 'A', rangeLength: 0 }]).type, FeedbackType.Caps);
  assert.equal(
    classifyDocumentChanges([{ text: '\n  ', rangeLength: 0 }]).type,
    FeedbackType.Confirm,
  );
  assert.equal(classifyDocumentChanges([{ text: '', rangeLength: 1 }]).type, FeedbackType.Delete);
});

test('selection rules follow osu selectionStarted transitions', () => {
  const text = 'alpha beta';
  const tracker = new SelectionFeedbackTracker();
  assert.equal(
    tracker.classify(null, { start: 0, end: text.length }, text).type,
    FeedbackType.SelectAll,
  );
  const second = new SelectionFeedbackTracker();
  assert.equal(second.classify(null, { start: 0, end: 5 }, text).type, FeedbackType.SelectWord);
  assert.equal(
    second.classify({ start: 0, end: 5 }, { start: 0, end: 6 }, text).type,
    FeedbackType.SelectCharacter,
  );
  assert.equal(
    second.classify({ start: 0, end: 6 }, { start: 6, end: 6 }, text).type,
    FeedbackType.Deselect,
  );
  assert.equal(
    second.classify({ start: 1, end: 1 }, { start: 3, end: 3 }, text).type,
    FeedbackType.Move,
  );
});

test('ordinary mouse drags are character selections, only double click is word selection', () => {
  const tracker = new SelectionFeedbackTracker();
  const text = 'alpha beta';
  assert.equal(tracker.classify(null, { start: 0, end: 2 }, text, 'mouse', 1000), null);
  assert.equal(
    tracker.classify({ start: 0, end: 2 }, { start: 0, end: 5 }, text, 'mouse', 1001).type,
    FeedbackType.SelectCharacter,
  );
  const doubleClick = new SelectionFeedbackTracker();
  assert.equal(
    doubleClick.classify(null, { start: 0, end: 5 }, text, 'doubleClick').type,
    FeedbackType.SelectWord,
  );
});

test('word-start double click and first shift click resolve through gesture tracking', () => {
  const text = 'alpha beta';
  const doubleClick = new SelectionFeedbackTracker();
  assert.equal(doubleClick.classify(null, { start: 0, end: 5 }, text, 'mouse', 1000), null);
  assert.equal(doubleClick.tick(1039), null);
  assert.equal(doubleClick.tick(1040).type, FeedbackType.SelectWord);

  const shiftClick = new SelectionFeedbackTracker();
  assert.equal(shiftClick.classify(null, { start: 0, end: 5 }, text, 'mouse', 2000), null);
  assert.equal(shiftClick.tick(2040).type, FeedbackType.SelectWord);

  const shiftAfterKeyboard = new SelectionFeedbackTracker();
  assert.equal(
    shiftAfterKeyboard.classify(null, { start: 0, end: 2 }, text, 'keyboard').type,
    FeedbackType.SelectWord,
  );
  assert.equal(
    shiftAfterKeyboard.classify({ start: 0, end: 2 }, { start: 0, end: 5 }, text, 'mouse').type,
    FeedbackType.SelectWord,
  );
});

test('keyboard debounce and pitch match OsuTextBox rules', () => {
  let now = 100;
  const sequencer = new FeedbackSequencer(
    () => now,
    () => 0.5,
  );
  const first = sequencer.keyboard({ type: FeedbackType.Add });
  assert.equal(first.pitch, 1);
  assert.equal(sequencer.keyboard({ type: FeedbackType.Add }), null);
  now += 15;
  const selection = sequencer.keyboard({ type: FeedbackType.SelectCharacter, selectedRatio: 0.5 });
  assert.equal(selection.pitch, 1.075);
});
