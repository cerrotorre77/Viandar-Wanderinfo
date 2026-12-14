# Wanderwege Euregio · VIANDAR

Karte der amtlichen Wanderwege aus Tirol, Südtirol und dem Trentino auf der Ridian Grundkarte.

* Wanderrouten aus Südtirol und dem Trentino mit Suche nach Wegnummer, Name, Gemeinde und Ort
* Farbe und Filter nach Schwierigkeit (Wegekonzept CAI / SAT, in Südtirol meist ohne Angabe)
* Wegsperrungen als eigene Ebene und Liste, Hinweis bei betroffenen Routen
* Ausgesetztheit pro Route als Band, Ebene der Ausgesetztheitskarte über den Routen
* Wegenetz Tirol live als Kacheln, Wetter von Open-Meteo, GPX Download

## Daten

`data.js` wird täglich von der GitHub Action `Daten aktualisieren` aus dem DIGIWAY Paket
`latest_geojson.zip` erstellt (`tools/build.mjs` mit `tools/build-core.js`).
Die Action übernimmt die Datei nur, wenn sich der Datenstand geändert hat.

Lokal: `node tools/build.mjs <ordner mit FC1_latest.geojson und FC2_latest.geojson> data.js 2026-11-26`

## Quellen

* DIGIWAY, Europaregion Tirol Südtirol Trentino. Die Lizenz des harmonisierten Datensatzes ist noch zu klären (Kontakt Euregio)
* Ausgesetztheitskarte Euregio, Land Tirol, CC BY 4.0
* Ridian Karte von Ubique, © OpenStreetMap contributors
* Ortssuche Photon (komoot), Wetter Open-Meteo
