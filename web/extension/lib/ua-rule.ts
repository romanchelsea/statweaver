// STRATZ rejects requests without "User-Agent: STRATZ_API", and Chromium drops a User-Agent
// set on fetch, so a declarativeNetRequest rule adds it to the extension's own STRATZ calls.
const RULE_ID = 1;

type Dnr = Pick<typeof chrome.declarativeNetRequest, 'updateDynamicRules'>;

export function uaRule(extensionId: string): chrome.declarativeNetRequest.Rule {
  return {
    id: RULE_ID,
    priority: 1,
    action: {
      type: 'modifyHeaders' as chrome.declarativeNetRequest.RuleActionType,
      requestHeaders: [
        {
          header: 'User-Agent',
          operation: 'set' as chrome.declarativeNetRequest.HeaderOperation,
          value: 'STRATZ_API',
        },
      ],
    },
    condition: {
      requestDomains: ['api.stratz.com'],
      initiatorDomains: [extensionId],
      resourceTypes: ['xmlhttprequest' as chrome.declarativeNetRequest.ResourceType],
    },
  };
}

export async function installUaRule(
  dnr: Dnr = chrome.declarativeNetRequest,
  extensionId: string = chrome.runtime.id,
): Promise<void> {
  await dnr.updateDynamicRules({ removeRuleIds: [RULE_ID], addRules: [uaRule(extensionId)] });
}
