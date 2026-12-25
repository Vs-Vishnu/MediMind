const config = {
  appId: 'ai.medimind.emergency',
  appName: 'MediMind AI',
  webDir: '../frontend/dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0B5ED7',
  },
  plugins: {
    Geolocation: {
      enableHighAccuracy: true,
    },
  },
};

export default config;
