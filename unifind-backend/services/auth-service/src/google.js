/**
 * How POST /auth/google treats credentials:
 *   'verify'   – GOOGLE_CLIENT_ID is set: tokens are verified with Google (the secret is not needed for ID tokens).
 *   'mock'     – ALLOW_MOCK_GOOGLE=true and no client id: tokens are decoded WITHOUT verification (local testing only).
 *   'disabled' – neither: Google login returns 501.
 * The mock path is opt-in on purpose: defaulting it on (e.g. via NODE_ENV) lets anyone forge a token for any email.
 */
export function googleMode({ clientId, allowMock }) {
  if (clientId) return 'verify';
  return allowMock === 'true' ? 'mock' : 'disabled';
}
