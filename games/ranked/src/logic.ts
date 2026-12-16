// NASA, Planet Sizes and Locations in Our Solar System (April 2025).
// https://science.nasa.gov/solar-system/planets/planet-sizes-and-locations-in-our-solar-system/
const planets = [
  { label: "Mercury", km: 4880 },
  { label: "Venus", km: 12104 },
  { label: "Earth", km: 12756 },
  { label: "Mars", km: 6792 },
  { label: "Jupiter", km: 142984 },
  { label: "Saturn", km: 120536 },
  { label: "Uranus", km: 51118 },
  { label: "Neptune", km: 49528 },
];

export function diameters() {
  return {
    title: "Equatorial diameter: largest first",
    entries: [...planets].sort((a, b) => b.km - a.km)
      .map(({ label, km }) => ({ label, value: `${km.toLocaleString("en-US")} km` })),
  };
}
