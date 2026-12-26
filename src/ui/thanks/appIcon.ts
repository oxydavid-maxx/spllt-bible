/**
 * The app's own picture on the home screen, gold or as it was (光佑 2026-12-26). The pictures are inside the installer
 * (app.json, expo-alternate-app-icons), so a phone on an installer from before has no such module: null, and no button.
 * iOS shows its own notice of the change; an Android launcher may take a moment to redraw.
 */
interface IconModule { supportsAlternateIcons: boolean; getAppIconName(): string | null; setAlternateAppIcon(name: string | null): Promise<string | null> }
const GOLD = 'Gold';
let known: IconModule | null | undefined;
function iconModule(): IconModule | null {
  if (known !== undefined) return known;
  try { known = (require('expo-modules-core') as { requireOptionalNativeModule<T>(name: string): T | null }).requireOptionalNativeModule<IconModule>('ExpoAlternateAppIcons'); } catch { known = null; }
  if (known && !known.supportsAlternateIcons) known = null;
  return known;
}
export const iconCanChange = (): boolean => iconModule() !== null;
export const iconIsGold = (): boolean => { try { return iconModule()?.getAppIconName() === GOLD; } catch { return false; } };
/** What the phone says afterwards, not what was asked: Android's side of the package keeps a failure to itself. */
export async function changeIcon(gold: boolean): Promise<boolean> { await iconModule()?.setAlternateAppIcon(gold ? GOLD : null); return iconIsGold(); }
