export const Keyboard = Object.freeze({
  ADD: 'Keyboard/key-press',
  CAPS: 'Keyboard/key-caps.mp3',
  DELETE: 'Keyboard/key-delete.mp3',
  CONFIRM: 'Keyboard/key-confirm.mp3',
  INVALID: 'Keyboard/key-invalid.wav',
  MOVE: 'Keyboard/key-movement.mp3',
  SELECT_CHARACTER: 'Keyboard/select-char.wav',
  SELECT_WORD: 'Keyboard/select-word.wav',
  SELECT_ALL: 'Keyboard/select-all.wav',
  DESELECT: 'Keyboard/deselect.wav',
});

export enum FeedbackType {
  Add = 'add',
  Caps = 'caps',
  Delete = 'delete',
  Confirm = 'confirm',
  Invalid = 'invalid',
  Move = 'move',
  SelectCharacter = 'selectCharacter',
  SelectWord = 'selectWord',
  SelectAll = 'selectAll',
  Deselect = 'deselect',
}
