import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(join(folder, entry.name)) : /\.tsx$/.test(entry.name) ? [join(folder, entry.name)] : []);
it('opens every panel through PanelModal, so that none stands over a white navigation bar by night (光佑\'s Pixel, 2026-12-25)', () => {
  const own = [...files('src'), ...files('app')].filter((file) => /<Modal\b/.test(readFileSync(file, 'utf8'))).map((file) => file.replaceAll('\\', '/'));
  expect(own).toEqual(['src/ui/PanelModal.tsx']);
});
