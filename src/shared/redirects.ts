export type Rule = { domain: string; param: string; enabled: boolean };
export type RulesApi = {
  getRules(): Promise<Rule[]>;
  saveRules(rules: Rule[], previous: Rule[]): Promise<boolean>;
  onRulesChanged?(callback: () => void): void;
};
export const outlook = '*.safelinks.protection.outlook.com';

// Sólo nombres DNS explícitos. El único comodín disponible cubre las regiones de Safe Links.
export function domainName(input: string): string | null {
  const name = input.trim().toLowerCase().replace(/^https:\/\//, '').replace(/\/$/, '');
  if (name === outlook) return name;
  if (name.length > 253 || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(name)) return null;
  if (name.split('.').some(part => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))) return null;
  return name;
}

export function validRules(value: unknown): value is Rule[] {
  return Array.isArray(value) && value.length <= 100 && value.every(r =>
    r && Object.keys(r).length === 3 && typeof r.domain === 'string' && domainName(r.domain) === r.domain &&
    typeof r.param === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(r.param) &&
    typeof r.enabled === 'boolean') && new Set(value.map(r => r.domain)).size === value.length;
}

export function matchRule(url: URL, rules: Rule[]) {
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return;
  const rule = rules.find(r => r.domain === url.hostname) ??
    rules.find(r => r.domain === outlook && url.hostname.endsWith(outlook.slice(1)));
  return rule?.enabled ? rule : undefined;
}
