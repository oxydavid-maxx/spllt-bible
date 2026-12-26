import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// 字的大小 (光佑 2026-12-25「整個系統的字型大小一起調整」).
describe('字的大小', () => {
  it('Theme.ts loads it first, so that every style is written with it', () => {
    const imports = [...readFileSync('src/ui/Theme.ts', 'utf8').matchAll(/^import .*from '(.*)';|^import '(.*)';/gm)].map((match) => match[1] ?? match[2]);
    expect(imports[0]).toBe('./textSize');
  });
  it('keeps the app as it was until somebody chooses, with the scripture at 20', async () => {
    vi.resetModules();
    const { STARTED_SIZE, roomFor, TEXT_SIZES } = await import('../../src/ui/textSize');
    expect(STARTED_SIZE).toMatchObject({ id: 'normal', app: 1, scripture: 20 });
    expect(roomFor(38)).toBe(38);
    // What the scripture reader takes: 12 to 28, by twos.
    for (const { scripture } of TEXT_SIZES) expect(scripture >= 12 && scripture <= 28 && scripture % 2 === 0).toBe(true);
    expect(readFileSync('patches/@youversion+platform-react-ui+2.12.0.patch', 'utf8').match(/^\+ {2}MAX: 28,/gm)).toHaveLength(2);
  });
});
