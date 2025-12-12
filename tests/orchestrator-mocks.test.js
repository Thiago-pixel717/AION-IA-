// Minimal unit test (Node) to validate provider fallback behavior
// Run: node tests/orchestrator-mocks.test.js

const assert = require('assert');

async function callProviderWithTimeoutMock({
  order = ['openai', 'claude', 'gemini'],
  adapters,
  messages = [],
  primaryTimeoutMs = 8000,
  retry = 1,
}) {
  let attempt = 0;
  for (let idx = 0; idx < order.length; idx++) {
    const provider = order[idx];
    let tries = 0;
    while (tries <= retry) {
      tries += 1;
      attempt += 1;
      const timeout = idx === 0 ? primaryTimeoutMs : Math.max(6000, primaryTimeoutMs - 1000);
      try {
        const fn = adapters[provider];
        const { text, metadata } = await fn(messages, timeout);
        if (text && text.trim()) {
          return { provider, text, metadata, attempt };
        }
        throw new Error('empty text');
      } catch (e) {
        if (tries > retry) break; // fallback to next provider
      }
    }
  }
  throw new Error('all providers failed');
}

async function testFallback() {
  let openaiCalls = 0;
  const adapters = {
    openai: async () => {
      openaiCalls += 1;
      throw new Error('openai down');
    },
    claude: async () => ({ text: 'ok from claude', metadata: { model: 'anthropic/claude-3-5-sonnet' } }),
    gemini: async () => ({ text: 'ok from gemini', metadata: { model: 'google/gemini-2.5-flash' } }),
  };

  const res = await callProviderWithTimeoutMock({ order: ['openai', 'claude', 'gemini'], adapters, messages: [{ role: 'user', content: 'teste' }] });
  assert.strictEqual(res.provider, 'claude');
  assert.strictEqual(res.text, 'ok from claude');
  assert.ok(res.attempt >= 2, 'should attempt primary then fallback');
  console.log('[PASS] Fallback to second provider when primary fails');
}

async function testRetryThenFallback() {
  let openaiCalls = 0;
  const adapters = {
    openai: async () => {
      openaiCalls += 1;
      throw new Error(`openai down #${openaiCalls}`);
    },
    claude: async () => ({ text: 'ok', metadata: {} }),
  };
  const res = await callProviderWithTimeoutMock({ order: ['openai', 'claude'], adapters, retry: 1 });
  assert.strictEqual(res.provider, 'claude');
  console.log('[PASS] Retry primary once then fallback to secondary');
}

(async () => {
  await testFallback();
  await testRetryThenFallback();
})();
