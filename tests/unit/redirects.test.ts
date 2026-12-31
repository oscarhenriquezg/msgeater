import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAllAttachmentHashes } from '../../src/main/parser/AnyMessage';
import { readLight } from '../../src/main/parser/light';
import { inspectLink } from '@shared/light-links';
import { domainName, outlook, validRules } from '@shared/redirects';
import { buildSignals } from '@shared/forensics';

const host = 'nam01.safelinks.protection.outlook.com';
const rules = [{ domain:host, param:'url', enabled:true }];
const wrap = (url: string) => 'https://' + host + '/?url=' + encodeURIComponent(url) + '&data=private';
const label = 'empresa.example';
const safe = wrap('https://empresa.example/ruta?x=1&y=2');

describe('Intermediarios', () => {
  it('sólo aplica a un nombre autorizado y mantiene la URL de apertura', () => {
    expect(inspectLink(safe,label)?.mismatch).toBe(true);
    expect(inspectLink(safe,label,rules)).toMatchObject({
      url:safe, via:[host], mismatch:false, destination:'https://empresa.example/ruta?x=1&y=2'
    });
    for (const name of [host + '.example', 'attacker.' + host, host + ':8080']) {
      expect(inspectLink(safe.replace(host,name), label,rules)?.via).toEqual([]);
    }
    expect(inspectLink(safe.replace('https:', 'http:'), label,rules)?.via).toEqual([]);
    expect(inspectLink(safe,label,[{domain:outlook, param:'url',enabled:true}])?.mismatch).toBe(false);
    expect(inspectLink(safe,label,[{...rules[0]!,enabled:false}])?.mismatch).toBe(true);
  });
  it('rechaza reglas ambiguas y conserva las alertas del destino final', () => {
    expect(domainName('https://' + host + '/')).toBe(host);
    for (const name of ['*.com','*.co.uk','evil.example/?url=x','info@bank.example','bad..example']) {
      expect(domainName(name)).toBeNull();
    }
    expect(validRules([...rules,...rules])).toBe(false);
    expect(inspectLink(wrap(wrap('https://otro.example')),label,rules)?.mismatch).toBe(true);
    for (const link of [wrap('javascript:alert(1)'), safe + '&url=https://otro.example', wrap('https://a@b.example'), wrap('')]) {
      expect(inspectLink(link,label,rules)).toMatchObject({unresolved:true, destination:undefined});
    }
    const signals = (href:string) => buildSignals({rules, auth:[], addresses:{},attachments:[], urls:[href],
      links:[{href,text:label}],sameOrganization:()=>true}).map(s=>s.kind);
    expect(signals(safe)).toEqual([]);
    expect(signals(wrap('https://bit.ly/a'))).toEqual(expect.arrayContaining(['shortened-url','link-mismatch']));
    expect(signals(wrap('opaque'))).toContain('redirect-unknown');
  });
});

it.each(['html-basic.msg','sample.eml','sample.emlx'])('Light y Full calculan el mismo SHA-256 de %s', async file => {
  const input = readFileSync(join(import.meta.dirname,'../fixtures',file));
  const result = await readLight(Uint8Array.from(input).buffer);
  if (!result.ok) throw new Error('No se pudo abrir');
  const hashes = result.document.attachments.map(({id,sha256})=>({id,sha256}));
  expect(hashes.length).toBeGreaterThan(0);
  expect(hashes).toEqual(await getAllAttachmentHashes(input));
});
