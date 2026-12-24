import type { Map as LeafletMap, TileLayer } from "leaflet";

type Leaflet = typeof import("leaflet");

/**
 * The map under every pin: TomTom with live traffic when NEXT_PUBLIC_TOMTOM_KEY is set,
 * OpenStreetMap without it, or if TomTom refuses the key or its monthly allowance runs out.
 * The key is public by nature (the browser asks for the images), so in TomTom's dashboard
 * it is limited to our domains.
 */
export function addBaseMap(L: Leaflet, map: LeafletMap, { traffic = false } = {}): void {
  const osm = () =>
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
  const key = process.env.NEXT_PUBLIC_TOMTOM_KEY;
  if (!key) {
    osm();
    return;
  }
  // tileSize=512 is the same square drawn sharper: the grid stays Leaflet's usual 256.
  const query = `key=${encodeURIComponent(key)}&tileSize=512`;
  const layers: TileLayer[] = [
    L.tileLayer(`https://api.tomtom.com/map/1/tile/basic/main/{z}/{x}/{y}.png?${query}`, {
      maxZoom: 19,
      attribution: "&copy; TomTom",
    }),
  ];
  if (traffic) {
    layers.push(L.tileLayer(`https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?${query}`, { maxZoom: 19, opacity: 0.7 }));
  }
  let loaded = false;
  layers[0].once("tileload", () => (loaded = true));
  layers[0].on("tileerror", () => {
    // One lost image is the network; none at all is the key.
    if (loaded || !map.hasLayer(layers[0])) return;
    for (const layer of layers) layer.remove();
    osm();
  });
  for (const layer of layers) layer.addTo(map);
}
