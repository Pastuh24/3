import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ru.contourmap.app',
  appName: 'Контурная карта',
  webDir: 'dist',
  android: {
    allowMixedContent: false
  },
  plugins: {
    SystemBars: {
      style: 'LIGHT'
    }
  }
};

export default config;
