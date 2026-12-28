// node --test test/google.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { googleMode } from '../services/auth-service/src/google.js';

test('a client id alone enables real verification', () => {
  assert.equal(googleMode({ clientId: '123.apps.googleusercontent.com', allowMock: undefined }), 'verify');
});

test('unverified mock tokens need an explicit ALLOW_MOCK_GOOGLE=true', () => {
  assert.equal(googleMode({ clientId: '', allowMock: 'true' }), 'mock');
  assert.equal(googleMode({ clientId: '', allowMock: undefined }), 'disabled');
  assert.equal(googleMode({ clientId: '', allowMock: 'false' }), 'disabled');
});

test('a real client id wins over the mock flag', () => {
  assert.equal(googleMode({ clientId: '123.apps.googleusercontent.com', allowMock: 'true' }), 'verify');
});
