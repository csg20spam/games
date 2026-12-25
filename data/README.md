# data/ - source datasets, committed with their hashes

The rule, adopted 25 Dec 2026 after /downloads ate three source datasets the build depended on
(`bandra_food_layer_v25.csv`, `card-data-51a847f7.json`, `bandra_places_v24-3b919fe6.json`): any
downloaded dataset a build depends on is committed here, with its hash, at the moment it is first
used. If a licence forbids redistributing the file, commit the hash, the URL, the date and the
column list instead, so it can be re-fetched and checked.

| file | bytes | sha256 | fnv1a | what it is |
| --- | --- | --- | --- | --- |
| `food-layer-rebuild.md` | 9,906 | `212ef98f0bb9c32f` | `a0768925` | how the food layer was rebuilt after the CSV was lost: the Overpass query, the bbox, and the rules for turning OSM tags into a place list |
| `proposed-46.json` | 16,061 | `a40f05e102928d74` | `71b714d3` | 46 places proposed for dish lines, with the source each line must come from. Dish lines are written one at a time from each place's own site; four are grounded and the rest are deliberately empty |
| `osm-places-171.json` | 65,267 | `c4ede50ab0d3edf4` | `b0b039f6` | 171 named eat-and-drink places from OpenStreetMap with coordinates and street assignments |

## osm-places-171.json provenance

- Source: OpenStreetMap, via the Overpass API, `amenity` in (restaurant, cafe, fast_food, bar, pub)
  plus named food shops.
- Bounding box: 19.052956, 72.824996 to 19.071044, 72.844004 (Bandra, Mumbai).
- Fetched: 25 Dec 2026. 171 places after the name filter.
- Licence: ODbL 1.0 (OpenStreetMap contributors). Attribution is required if this is redistributed;
  the derived place list in the build is factual data, and the attribution belongs on any page that
  shows it.
