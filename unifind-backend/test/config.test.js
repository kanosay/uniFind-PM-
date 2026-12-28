// node --test test/config.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAllowedOrigin } from '@unifind/shared/config';

const allowList = ['http://localhost:5173'];
const dev = { allowList, env: 'development' };
const prod = { allowList, env: 'production' };

test('requests without Origin (curl, server-to-server) are allowed', () => {
  assert.equal(isAllowedOrigin(undefined, prod), true);
});

test('listed origin is allowed in every env', () => {
  assert.equal(isAllowedOrigin('http://localhost:5173', prod), true);
});

test('any localhost / 127.0.0.1 port is allowed in development only', () => {
  assert.equal(isAllowedOrigin('http://localhost:5174', dev), true);
  assert.equal(isAllowedOrigin('http://127.0.0.1:5173', dev), true);
  assert.equal(isAllowedOrigin('http://localhost:5174', prod), false);
});

test('foreign origins are rejected', () => {
  assert.equal(isAllowedOrigin('https://evil.com', dev), false);
  assert.equal(isAllowedOrigin('http://localhost.evil.com', dev), false);
});
