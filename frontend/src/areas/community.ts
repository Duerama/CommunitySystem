// src/areas/community.ts

// ชื่อพื้นที่
export const COMMUNITY_NAME = "ชุมชนผังเมือง 4";

// ✅ GeoJSON ที่คุณส่งมา (คงค่าเดิมไว้ทั้งหมด)
// หมายเหตุ: มีทั้ง Point และ Polygon แต่เราจะใช้ Polygon เป็นขอบเขตแผนที่
export const COMMUNITY_GEOJSON = {
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {},
      "geometry": {
        "coordinates": [70.76353453919631, -30.24586626943806],
        "type": "Point"
      }
    },
    {
      "type": "Feature",
      "properties": {},
      "geometry": {
        "coordinates": [
          [
            [101.28371872954284, 6.528890555838913],
            [101.2912198425015,  6.528890555838913],
            [101.2912198425015,  6.537902437724867],
            [101.28371872954284, 6.537902437724867],
            [101.28371872954284, 6.528890555838913]
          ]
        ],
        "type": "Polygon"
      }
    }
  ]
} as const;

// ✅ ดึง ring แรกของ Polygon แล้ว "สลับแกน" จาก [lng,lat] → [lat,lng]
// เพื่อให้ใช้กับ <Polygon positions={...}> ของ react-leaflet ได้
const _polyRing =
  (COMMUNITY_GEOJSON.features.find(f => f.geometry?.type === "Polygon")?.geometry as any)
    ?.coordinates?.[0] as number[][];

export const COMMUNITY_POLYGON: [number, number][] =
  Array.isArray(_polyRing)
    ? _polyRing.map(([lng, lat]) => [lat, lng] as [number, number])
    : [];

// (ทางเลือก) ถ้าอยากใช้แสดง GeoJSON ทั้งก้อนด้วย <GeoJSON data={...} />
// ก็ export ตัวนี้ไว้ด้วยได้
export const COMMUNITY_AREA = COMMUNITY_GEOJSON;
