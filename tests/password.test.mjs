import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { phone } from './fakes.mjs';
import PasswordInput from '../src/auth/components/PasswordInput/index.tsx';

/** Renders the real component with the smallest possible stand-in for React's hooks. */
function field(props = {}) {
  const slots = [];
  let value = props.value ?? 'secret1';
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  const render = () => {
    let i = 0;
    const slot = (initial) => { const at = i++; if (!(at in slots)) slots[at] = initial; return at; };
    const before = internals.H;
    internals.H = {
      useState: (initial) => { const at = slot(initial); return [slots[at], (next) => { slots[at] = next; }]; },
      useRef: (initial) => slots[slot({ current: initial })],
    };
    try {
      const [, input, eye] = PasswordInput({ ...props, value, onChangeText: (text) => { value = text; } }).props.children;
      return { input: input.props, eye: eye.props, icon: eye.props.children.type, inputType: input.type, inputKey: input.key };
    } finally { internals.H = before; }
  };
  return { render, get value() { return value; } };
}

test('hidden by default, and the eye shows and hides it without touching the text', () => {
  const f = field();
  assert.equal(f.render().input.secureTextEntry, true);
  assert.equal(f.render().icon, 'Eye');
  f.render().eye.onPress();
  assert.equal(f.render().input.secureTextEntry, false);
  assert.equal(f.render().icon, 'EyeOff');
  f.render().eye.onPress();
  assert.equal(f.render().input.secureTextEntry, true);
  assert.equal(f.value, 'secret1');
  assert.equal(f.render().inputKey, null); // same input stays mounted: keyboard and cursor are kept
});

test('each field has its own button, named for screen readers', () => {
  const a = field({ subject: 'new password' });
  const b = field({ subject: 'confirm password' });
  a.render().eye.onPress();
  assert.equal(a.render().eye.accessibilityLabel, 'Hide new password');
  assert.equal(b.render().eye.accessibilityLabel, 'Show confirm password');
  assert.equal(b.render().input.secureTextEntry, true);
});

test('iPhone: hiding again does not lose the text on the next key', () => {
  phone.os = 'ios';
  const f = field();
  f.render().eye.onPress();
  f.render().eye.onPress();
  f.render().input.onChangeText('x'); // iOS wiped the field and reports only the new key
  assert.equal(f.value, 'secret1x');
  f.render().input.onChangeText('secret1xy');
  assert.equal(f.value, 'secret1xy');
  phone.os = 'android';
});
