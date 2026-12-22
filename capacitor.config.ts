import type { CapacitorConfig } from '@capacitor/cli';

/**
 * One web build (dist/) runs as the website and inside the Android app (and the
 * iOS app later). The appId is permanent once published to a store.
 */
const config: CapacitorConfig = {
  appId: 'com.infiniteshikaku.app',
  appName: 'Infinite Shikaku',
  webDir: 'dist',
  backgroundColor: '#cdebf7',
  android: { backgroundColor: '#cdebf7' },
  ios: { backgroundColor: '#cdebf7' },
  plugins: {
    SystemBars: {
      // edge to edge; the CSS already pads with env(safe-area-inset-*)
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'LIGHT', // dark icons on the light default theme; src/native.ts follows the chosen theme
    },
  },
};

export default config;
