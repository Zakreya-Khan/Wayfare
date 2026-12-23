# Wayfare credits

## Maps, travel and weather

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). The bundled Paris map data in `src/data` comes from [OpenFreeMap](https://openfreemap.org/) using [OpenMapTiles](https://openmaptiles.org/). Files are original planet vector tiles from the 20261214_190122_pt set. Names have the form X-Y.pbf, at zoom 12 for X 2073–2075 and zoom 13 for X 4147–4151. See [tile source](https://tiles.openfreemap.org/planet). The included sample walking route data is in `src/routes.json`. Map data retains its source license.

The planner uses [Leaflet](https://leafletjs.com/), [Photon](https://photon.komoot.io/), [OSRM](https://project-osrm.org/), [FOSSGIS routing](https://routing.openstreetmap.de/), [Open-Meteo](https://open-meteo.com/) and [GeoNames](https://www.geonames.org/). Map directions open in Google Maps. Forecast data from Open-Meteo is available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Review provider terms and arrange suitable service capacity before any commercial or public launch.

## Photos

The demonstration photos are from [Unsplash](https://unsplash.com/license). They are illustrative and do not represent actual travelers or bookings. Photo links by bundled filename follow.

- [1.jpg](https://images.unsplash.com/photo-1431274172761-fca41d930114)
- [10.jpg](https://images.unsplash.com/photo-1506794778202-cad84cf45f1d)
- [13.jpg](https://images.unsplash.com/photo-1517248135467-4c7edcad34c4)
- [16.jpg](https://images.unsplash.com/photo-1522093007474-d86e9bf7ba6f)
- [17.jpg](https://images.unsplash.com/photo-1527668752968-14dc70a27c95)
- [20.jpg](https://images.unsplash.com/photo-1534528741775-53994a69daeb)
- [22.jpg](https://images.unsplash.com/photo-1549144511-f099e773c147)
- [23.jpg](https://images.unsplash.com/photo-1550340499-a6c60fc8287c)
- [28.jpg](https://images.unsplash.com/photo-1569949381669-ecf31ae8e613)
- [5.jpg](https://images.unsplash.com/photo-1495474472287-4d71bcdd2085)
- [7.jpg](https://images.unsplash.com/photo-1499856871958-5b9627545d1a)
- [8.jpg](https://images.unsplash.com/photo-1500648767791-00dcc994a43e)
- [cover.jpg](https://images.unsplash.com/photo-1502602898657-3e91760cbb34)
- [p1.jpg](https://images.unsplash.com/photo-1603378995290-8d4ce0495ddd)
- [p10.jpg](https://images.unsplash.com/photo-1732841021162-b3c37f05e6eb)
- [p14.jpg](https://images.unsplash.com/photo-1661681241250-ffd062ad125f)
- [p15.jpg](https://images.unsplash.com/photo-1555425748-f780612e5634)
- [p17.jpg](https://images.unsplash.com/photo-1772119044027-04e80adeda6b)
- [p20.jpg](https://images.unsplash.com/photo-1760281852636-76862953d7ba)
- [p23.jpg](https://images.unsplash.com/photo-1554663565-f60b88adfa08)
- [p4.jpg](https://images.unsplash.com/photo-1587648415693-4a5362b2ce41)
- [p6.jpg](https://images.unsplash.com/photo-1567942585146-33d62b775db0)
- [p7.jpg](https://images.unsplash.com/photo-1664008546045-a85ca0b2e869)
- [travel.jpg](https://images.unsplash.com/photo-1527668752968-14dc70a27c95)
- [wide.jpg](https://images.unsplash.com/photo-1550340499-a6c60fc8287c)

## Software and fonts

The web UI uses DM Sans, Manrope and Lucide. The project dependencies and versions are listed in package-lock.json. Included third-party license files are in licenses/.

## Airport and travel services

The 4,134-entry local lookup includes data from [OurAirports](https://ourairports.com/data/) and [mwgg/Airports](https://github.com/mwgg/Airports). The latter MIT notice is in licenses/mwgg-Airports-LICENSE.txt. Zone estimates use tz-lookup. Review airport names and time zones when entering bookings. PostalMime reads email files. Both package license notices are included.

[Wikipedia geosearch](https://www.mediawiki.org/wiki/API:Geosearch) links to nearby articles. Check the linked page for its contributors, source and license. [Open-Meteo historical weather](https://open-meteo.com/en/docs/historical-weather-api) provides the past-week comparisons. [Frankfurter](https://frankfurter.dev/) supplies reference exchange rates. FlightStats, Google Travel, Google Maps, Apple Maps and Waze links open external services.

Optional integrations include [Aviationstack](https://aviationstack.com/documentation), [SerpApi Google Flights](https://serpapi.com/google-flights-api), [SerpApi Google Hotels](https://serpapi.com/google-hotels-api), [Google Identity Services](https://developers.google.com/identity/oauth2/web/guides/use-token-model), the [Gmail API](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list) and [Anthropic](https://platform.claude.com/docs/). No affiliation or provider access is included.

## Offline atlas

The bundled world land contours and city labels in `src/globe.txt` are derived from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) at 1:110m and 1:10m scales. Paris streets use the OpenFreeMap tiles credited above. `src/streets.txt` contains a Paris viewport and empty optional feature arrays. The optional map builder accepts an OpenStreetMap regional extract. Keep its attribution with any generated data. Both text files use base64-encoded zlib-compressed JSON and WGS 84 coordinates, longitude first.
