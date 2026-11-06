# Hotel detail extension — 2026-10-19

Later category UX approval supersedes the minimum-three behavior recorded below:
both hotel and attraction categories are now visible from one published record.
See [current category presentation](../../../docs/03-design/frontend/discovery/category-presentation-review.md).

The owner selected Shushupe Hotel and Grand Hotel Villa Rosa. This extension adds
two public catalog entries and hotel-specific content inside the existing place
modal, preserving the map, direct links, language selection and sharing.

## Implementation and acceptance

`hotel-visitor-info.ts` holds typed hotel amenities, rooms, capacity, optional
nightly reference prices, photos and contact links. `HotelDetails.astro` renders
both hotels without branching on hotel IDs. Attraction admission and visiting
hours remain separate. An absent rate displays an inquiry message, never zero.
Adding another hotel needs catalog and typed content records, not another page
component. This is static content: there is no reservation or live pricing API.

The minimum category size remains three. These two hotels are available in All
places, nearby map results and direct links; Hotels is intentionally below the
category visibility threshold. No third property or revised threshold is implied.

## Public evidence

Sources were checked on 2026-10-19; ignored HTML snapshots are under
`.cache/hotel-research/` on this workstation. No review scores or claim that these
are objectively the two most popular hotels is published.

### Shushupe

- [Rooms](https://shushupehotel.pe/habitaciones/): four named room types.
- [Single](https://shushupehotel.pe/room/habitacion-individual/) and
  [Confort](https://shushupehotel.pe/room/shushupe-confort/): room sizes and
  equipment. Air conditioning is attributed specifically to Confort.
- [Terrace](https://shushupehotel.pe/la-terraza/): pool, terrace and buffet breakfast.
- [Restobar](https://shushupehotel.pe/restobar/): restobar and karaoke.
- [Contact](https://shushupehotel.pe/contactanos/): Alameda Perú 362 and current
  phone. Its official Google Maps destination provides -9.2995758, -76.0012545.
- [Booking inquiry](https://shushupehotel.pe/booking/): external inquiry link.

No current numeric official rate was found. A July 2024 holiday article is too
old to present as a current price. Partner pages disagree about pets and arrival
times, so those policies are left for confirmation. English theme placeholder
text and stock chef imagery on the official site were excluded.

### Grand Hotel Villa Rosa

- [Homepage](https://www.grandhotelvillarosa.com/): general amenities, corporate
  invoicing, and JSON-LD coordinates -9.2956, -75.998. These are the hotel's own
  published coordinates, not an independently surveyed entrance.
- [Room listing](https://www.grandhotelvillarosa.com/habitaciones): direct HTML
  snapshot for 19–20 October 2026, one guest; eight listed room types, capacities
  and reference nightly prices S/120–250. Cached search results and other date
  selections show different room inventories and prices. The local snapshot is
  not an exhaustive or live inventory; the official listing remains the place
  to confirm current availability. Breakfast and parking inclusions are attached
  only to the rooms explicitly listing them.
- [Contact](https://grandhotelvillarosa.com/contacto): reception open 24 hours and
  mobile +51 941656297. The page contains conflicting address strings; homepage
  structured data and contact metadata say Av. Pimentel 223–227, while the map
  caption says 226 and another footer uses Jr. Erickson. The UI asks visitors to
  confirm the entrance with reception. Reception hours are not check-in policy.

The services URL returned 404. Cancellation, taxes, definitive check-in/out and
pet rules are not inferred. No pool is advertised for this hotel in TinGO.

## Photo provenance and release limit

Two actual hotel photographs are stored locally, without remote image requests:

| File | Official image URL | Dimensions |
| --- | --- | --- |
| `shushupe.jpg` | https://shushupehotel.pe/wp-content/uploads/2017/11/Terraza2-1.jpg | 800×600 |
| `villa-rosa.webp` | https://www.grandhotelvillarosa.com/uploads/room_photos/room_6a7ff0656c4de9.52595491.webp | 1440×1080 |

Both sites reserve copyright. Source credit is displayed; no redistribution
license or permission has been established. These photos are local evaluation
references. Obtain permission or replace them with licensed assets before public
release, alongside the existing waterfall image release restriction.

## Verification

Type checking, 46 unit tests, production build, dev/build cache integration,
isolated escaping/draft/private-content build, and all ten generated localized
pages passed. Browser checks cover both hotels from All places, local image
loading, room counts, truthful missing rates, contact numbers, unchanged map
document, mobile/desktop overflow, modal history, language and sharing. Four
category and two province viewport scenarios passed without external requests.
Screenshots were reviewed at 360×800 and 1440×900 under the ignored review cache.

The category-unavailability test initially imported a stale Vite module instance
after HMR. It now mutates the exact module resource loaded by that page, including
its timestamp; the application logic did not require a workaround.
