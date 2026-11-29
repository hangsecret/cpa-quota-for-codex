export function usesAntigravityGeminiPool(account, modelId) {
  return account.provider === 'agy-antigravity-quota' && /^agy\/gemini-/i.test(modelId || '');
}

export function groupAccounts(accounts, modelId) {
  const matching = [];
  const others = [];
  for (const account of accounts) {
    const hasModelList = account.modelDiscovery === 'confirmed' && account.models?.length > 0;
    // Quota-only Antigravity accounts have a shared pool but no per-account model list.
    const matches = !!modelId && (hasModelList ? account.models.includes(modelId) : usesAntigravityGeminiPool(account, modelId));
    (matches ? matching : others).push(account);
  }
  return { matching, others };
}
