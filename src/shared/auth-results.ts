export interface AuthResult {
  mechanism: 'spf' | 'dkim' | 'dmarc' | 'arc';
  result: string;
}

/** Despliega las líneas continuadas (RFC 5322 folding). */
export function unfold(headers: string): string {
  return headers.replace(/\r?\n[ \t]+/g, ' ');
}

/** Resultados SPF/DKIM/DMARC/ARC de Authentication-Results y Received-SPF. */
export function parseAuthResults(headers: string): AuthResult[] {
  const lines = unfold(headers).split(/\r?\n/);
  const results: AuthResult[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    if (/^(authentication-results|arc-authentication-results):/i.test(line)) {
      for (const m of line.matchAll(/\b(spf|dkim|dmarc|arc)=([a-zA-Z0-9_-]+)/gi)) {
        const mechanism = m[1]!.toLowerCase() as AuthResult['mechanism'];
        const key = `${mechanism}:${m[2]!.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({ mechanism, result: m[2]!.toLowerCase() });
        }
      }
    } else if (/^received-spf:/i.test(line)) {
      const m = line.match(/^received-spf:\s*(\w+)/i);
      if (m && !seen.has(`spf:${m[1]!.toLowerCase()}`)) {
        seen.add(`spf:${m[1]!.toLowerCase()}`);
        results.push({ mechanism: 'spf', result: m[1]!.toLowerCase() });
      }
    }
  }
  return results;
}
