const EARTH_RADIUS_METERS = 6_371_000;
const DEGREES_TO_RADIANS = Math.PI / 180;

/** Returns the great-circle distance between two points, in metres. */
export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const latitudeDelta = (lat2 - lat1) * DEGREES_TO_RADIANS;
  const longitudeDelta = (lng2 - lng1) * DEGREES_TO_RADIANS;
  const firstLatitude = lat1 * DEGREES_TO_RADIANS;
  const secondLatitude = lat2 * DEGREES_TO_RADIANS;
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  const boundedHaversine = Math.min(1, Math.max(0, haversine));

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(boundedHaversine));
}
