import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fateeight.evolyn',
  appName: 'Evolyn',
  webDir: 'client/dist',
  backgroundColor: '#2d3166',
  android: { backgroundColor: '#2d3166', allowMixedContent: false },
  ios: { backgroundColor: '#2d3166', contentInset: 'automatic' },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#2d3166',
      showSpinner: false,
    },
    StatusBar: { style: 'DARK', backgroundColor: '#2d3166', overlaysWebView: false },
    Keyboard: { resize: 'native', style: 'DARK' },
    LocalNotifications: { iconColor: '#0A9875' },
  },
};

export default config;
