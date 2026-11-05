// The dev server that friends open in Expo Go runs with EXPO_GO_PUBLIC=1: a project tied to an EAS project id gets a signed
// manifest that opens only for the signed-in owner, so there the tie is left out. Store builds keep app.json as it is.
module.exports = ({ config }) => {
  if (process.env.EXPO_GO_PUBLIC !== '1') return config;
  const { eas, ...extra } = config.extra || {};
  const { updates, ...rest } = config;
  return { ...rest, extra };
};
