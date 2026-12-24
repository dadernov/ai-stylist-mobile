/** A temperature as the app writes it: «+12°», «–3°», «0°». */
export const formatDegrees = (temperature: number) => `${temperature > 0 ? '+' : temperature < 0 ? '–' : ''}${Math.abs(temperature)}°`;
