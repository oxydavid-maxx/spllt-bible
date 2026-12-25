import * as Updates from 'expo-updates';
import { theme } from './Theme';

// The app's own background behind the official reload screen, so the second of reloading looks like the app.
export const RELOAD_SCREEN = { backgroundColor: theme.colors.background, fade: true, spinner: { color: theme.colors.primaryText } };
/** 夜間模式 was chosen: the colours are read as the app starts, so it starts again, about a second. */
export async function restartInNewLight(): Promise<void> {
  try { await Updates.reloadAsync({ reloadScreenOptions: RELOAD_SCREEN }); } catch { /* the next start has it */ }
}
