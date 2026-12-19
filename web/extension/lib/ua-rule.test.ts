import { describe, expect, it, vi } from 'vitest';
import { installUaRule, uaRule } from './ua-rule';

describe('uaRule', () => {
  it('sets the STRATZ User-Agent only on requests the extension makes to api.stratz.com', () => {
    expect(uaRule('abc')).toEqual({
      id: 1,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [{ header: 'User-Agent', operation: 'set', value: 'STRATZ_API' }],
      },
      condition: {
        requestDomains: ['api.stratz.com'],
        initiatorDomains: ['abc'],
        resourceTypes: ['xmlhttprequest'],
      },
    });
  });
});

describe('installUaRule', () => {
  it('replaces rule 1 with the rule for this extension id', async () => {
    const dnr = { updateDynamicRules: vi.fn().mockResolvedValue(undefined) };
    await installUaRule(dnr, 'abc');
    expect(dnr.updateDynamicRules).toHaveBeenCalledTimes(1);
    expect(dnr.updateDynamicRules).toHaveBeenCalledWith({ removeRuleIds: [1], addRules: [uaRule('abc')] });
  });
});
