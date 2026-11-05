// The dev server that friends open in Expo Go runs with EXPO_GO_PUBLIC=1: a project tied to an EAS project id gets a signed
// manifest that opens only for the signed-in owner, so there the tie is left out. Store builds keep app.json as it is.
module.exports = ({ config }) => {
  // A published update that friends open in Expo Go without signing in: it has to name the Expo Go runtime it runs on.
  if (process.env.EXPO_GO_UPDATE === '1') return { ...config, runtimeVersion: `exposdk:${require('expo/package.json').version.split('.')[0]}.0.0` };
  if (process.env.EXPO_GO_PUBLIC !== '1') return config;
  const { eas, ...extra } = config.extra || {};
  const { updates, ...rest } = config;
  return { ...rest, extra };
};
