/**
 * Phone-app glue (Capacitor). Does nothing on the web, so the website and the
 * apps share every other line of code.
 */
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { kv } from './kv';
import { currentTheme, onThemeChange } from './theme';

export const isNative = Capacitor.isNativePlatform();

export interface NativeHooks {
  /** Handle the system back gesture. Return false to let the app close. */
  back(): boolean;
  /** Write the game state now (the OS may stop the app at any moment after this). */
  save(): void;
}

/** Status-bar icons that can be read on the current theme: light on dark, dark on light. */
function matchSystemBars() {
  const style = currentTheme().dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  SystemBars.setStyle({ style }).catch(() => {});
}

export async function setupNative(hooks: NativeHooks): Promise<void> {
  if (!isNative) return;
  matchSystemBars();
  onThemeChange(matchSystemBars);
  const { App } = await import('@capacitor/app');
  // Android back button / back gesture (iOS has none)
  await App.addListener('backButton', () => {
    if (!hooks.back()) void App.exitApp();
  });
  // going to the background: save and push the write to native storage
  await App.addListener('pause', () => {
    hooks.save();
    void kv.flush();
  });
  document.documentElement.classList.add('native', `platform-${Capacitor.getPlatform()}`);
}
