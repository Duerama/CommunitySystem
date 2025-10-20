// src/pages/MapPage.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { db, auth } from "../firebase";
import {
  collection,
  onSnapshot,
  query,
  where,
  Timestamp,
  doc,
} from "firebase/firestore";
import type { DocumentData } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import type { LatLngTuple } from "leaflet";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import { useLocation } from "react-router-dom";

/* =========================
   Types
   ========================= */
type HH = {
  id: string;
  houseNo?: string;
  name?: string;
  soi?: string;
  address?: string;
  lat?: number;
  lng?: number;
};

/* =========================
   Center/Bounds (ยะลา)
   ========================= */
const YALA_CENTER: LatLngTuple = [6.542, 101.263];
const YALA_BOUNDS = L.latLngBounds([6.2, 100.95], [6.85, 101.65]);

/* =========================
   Helpers
   ========================= */
function toNum(x: any): number | null {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string") {
    const n = parseFloat(x);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
function fitSmart(map: L.Map, pts: LatLngTuple[]) {
  if (pts.length === 0) {
    map.fitBounds(YALA_BOUNDS, { padding: [24, 24] });
    return;
  }
  if (pts.length === 1) {
    map.setView(pts[0], 16, { animate: true });
    return;
  }
  map.fitBounds(L.latLngBounds(pts), { padding: [32, 32], maxZoom: 16 });
}
function InitialFit({ points }: { points: LatLngTuple[] }) {
  const map = useMap();
  const doneRef = useRef(false);
  useEffect(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    fitSmart(map, points);
  }, [map, points]);
  return null;
}
function FlyAndOpen({ focus }: { focus: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    const latlng: LatLngTuple = [focus.lat, focus.lng];
    map.flyTo(latlng, 16, { animate: true, duration: 0.8 });
    const temp = L.marker(latlng).addTo(map).bindPopup("จุดที่เลือก").openPopup();
    return () => {
      map.removeLayer(temp);
    };
  }, [focus, map]);
  return null;
}
/** ทำให้ Leaflet reflow เมื่อ dep เปลี่ยน (เช่น เข้า/ออก fullscreen) */
function InvalidateOn({
  dep,
  refitPoints,
}: {
  dep: any;
  refitPoints?: LatLngTuple[];
}) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
      if (refitPoints && refitPoints.length) fitSmart(map, refitPoints);
    }, 60);
    return () => clearTimeout(t);
  }, [dep, map, refitPoints]);
  return null;
}

/* =========================
   Pin Icons
   ========================= */
const PINK_PIN = L.icon({
  iconUrl:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg width="28" height="40" viewBox="0 0 28 40" xmlns="http://www.w3.org/2000/svg">
        <defs><filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="1" stdDeviation="1.5" flood-opacity="0.25"/></filter></defs>
        <path filter="url(#shadow)" fill="#f472b6" d="M14 0C6.82 0 1 5.82 1 13c0 8.75 10.3 19.95 12.9 22.64.06.06.13.1.2.14.05.02.1.03.16.03s.11-.01.16-.03c.07-.04.14-.09.2-.14C16.7 32.95 27 21.75 27 13 27 5.82 21.18 0 14 0z"/><circle cx="14" cy="13" r="5.5" fill="white"/></svg>`
    ),
  iconSize: [28, 40],
  iconAnchor: [14, 36],
  popupAnchor: [0, -30],
});
const RED_BLINK_PIN = L.icon({
  iconUrl:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(`
      <svg width="32" height="44" viewBox="0 0 28 40" xmlns="http://www.w3.org/2000/svg">
        <defs><filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="1" stdDeviation="1.5" flood-opacity="0.35"/></filter></defs>
        <path filter="url(#shadow)" fill="#ef4444" d="M14 0C6.82 0 1 5.82 1 13c0 8.75 10.3 19.95 12.9 22.64.06.06.13.1.2.14.05.02.1.03.16.03s.11-.01.16-.03c.07-.04.14-.09.2-.14C16.7 32.95 27 21.75 27 13 27 5.82 21.18 0 14 0z"/>
        <circle cx="14" cy="13" r="5.5" fill="white"/>
        <circle cx="14" cy="13" r="3.2" fill="#ef4444"><animate attributeName="opacity" values="1;0.3;1" dur="1s" repeatCount="indefinite"/></circle>
      </svg>`),
  iconSize: [28, 40],
  iconAnchor: [14, 36],
  popupAnchor: [0, -30],
});
// 🟡 บ้านของฉัน
const GOLD_PIN = L.icon({
  iconUrl:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(`
      <svg width="30" height="44" viewBox="0 0 28 40" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="1" stdDeviation="1.5" flood-opacity="0.35"/>
          </filter>
        </defs>
        <path filter="url(#shadow)" fill="#f59e0b" d="M14 0C6.82 0 1 5.82 1 13c0 8.75 10.3 19.95 12.9 22.64.06.06.13.1.2.14.05.02.1.03.16.03s.11-.01.16-.03c.07-.04.14-.09.2-.14C16.7 32.95 27 21.75 27 13 27 5.82 21.18 0 14 0z"/>
        <circle cx="14" cy="13" r="5.5" fill="white"/>
        <circle cx="14" cy="13" r="3.2" fill="#f59e0b"/>
      </svg>
    `),
  iconSize: [28, 40],
  iconAnchor: [14, 36],
  popupAnchor: [0, -30],
});

/* =========================
   Floating Controls
   ========================= */
function MapButtons({
  points,
  onToggleBasemap,
  basemap,
  onToggleFullscreen,
  fullscreen,
}: {
  points: LatLngTuple[];
  onToggleBasemap: () => void;
  basemap: "osm" | "light";
  onToggleFullscreen: () => void;
  fullscreen: boolean;
}) {
  const map = useMap();
  return (
    <div className="leaflet-top leaflet-right">
      <div
        className="leaflet-control m-3 flex flex-col gap-2"
        onMouseDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => fitSmart(map, points)}
          className="rounded-xl bg-white/90 backdrop-blur px-3 py-2 shadow ring-1 ring-slate-200 hover:bg-slate-50"
        >
          🔍 พอดีจอ
        </button>

        <button
          onClick={() => {
            if (!navigator.geolocation) return alert("อุปกรณ์นี้ไม่รองรับตำแหน่ง");
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                const ll: LatLngTuple = [pos.coords.latitude, pos.coords.longitude];
                map.flyTo(ll, 16);
                L.circleMarker(ll, { radius: 8, color: "#06b6d4" })
                  .addTo(map)
                  .bindPopup("ตำแหน่งของฉัน")
                  .openPopup();
              },
              () => alert("ดึงตำแหน่งไม่สำเร็จ")
            );
          }}
          className="rounded-xl bg-white/90 backdrop-blur px-3 py-2 shadow ring-1 ring-slate-200 hover:bg-slate-50"
        >
          📍 ตำแหน่งฉัน
        </button>

        <button
          onClick={onToggleBasemap}
          className="rounded-xl bg-white/90 backdrop-blur px-3 py-2 shadow ring-1 ring-slate-200 hover:bg-slate-50"
        >
          🗺️ {basemap === "osm" ? "OSM" : "Light"}
        </button>

        <button
          onClick={onToggleFullscreen}
          className="rounded-xl bg-white/90 backdrop-blur px-3 py-2 shadow ring-1 ring-slate-200 hover:bg-slate-50"
        >
          {fullscreen ? "⤢ ย่อ" : "⤢ ขยาย"}
        </button>
      </div>
    </div>
  );
}

/* =========================
   Main Page
   ========================= */
export default function MapPage() {
  const [rows, setRows] = useState<HH[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  /** claims */
  const [role, setRole] = useState<"admin" | "household" | null>(null);
  const [community, setCommunity] = useState<string | null>(null);
  const [myHouseholdId, setMyHouseholdId] = useState<string | null>(null);

  const location = useLocation() as { state?: any };
  const focusState = location?.state?.focus as
    | { id?: string; lat?: number | string; lng?: number | string }
    | undefined;

  // UI states
  const [basemap, setBasemap] = useState<"osm" | "light">("osm");
  const [fullscreen, setFullscreen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // ติดตามการเข้า/ออก fullscreen (เพื่อปรับขนาด)
  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // อ่าน role/community/householdId จาก custom claims
  useEffect(() => {
    const off = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setRole(null);
        setCommunity(null);
        setMyHouseholdId(null);
        return;
      }
      try {
        const token = await u.getIdTokenResult(true);
        const c: any = token.claims || {};
        setRole((c.role as any) ?? null);
        setCommunity((c.community as any) ?? null);
        setMyHouseholdId((c.householdId as any) ?? null);
      } catch {
        setRole(null);
        setCommunity(null);
        setMyHouseholdId(null);
      }
    });
    return () => off();
  }, []);

  // บ้านที่มี followup ใกล้กำหนด
  const [urgentHH, setUrgentHH] = useState<Set<string>>(new Set());

  // โหลด households: admin → ทั้งชุมชน, household → บ้านตัวเอง
  useEffect(() => {
    setLoading(true);
    setErr(null);

    let unsub: (() => void) | undefined;

    // ยังไม่รู้บทบาท -> รอ
    if (!role) {
      setLoading(false);
      return;
    }

    if (role === "admin") {
      if (!community) {
        setRows([]);
        setLoading(false);
        return;
      }
      const hhRef = collection(db, "households");
      const qRef = query(hhRef, where("community", "==", community));
      unsub = onSnapshot(
        qRef,
        (snap) => {
          const data = snap.docs.map((d) => {
            const v = d.data() as DocumentData;
            return {
              id: d.id,
              houseNo: v.houseNo ?? "",
              name: v.headName ?? v.name ?? "",
              soi: v.soi ?? "",
              address: v.address ?? "",
              lat: toNum(v.lat) ?? undefined,
              lng: toNum(v.lng) ?? undefined,
            } as HH;
          });
          setRows(data);
          setLoading(false);
        },
        (e) => {
          setErr(e.message || "โหลดข้อมูลไม่สำเร็จ");
          setLoading(false);
        }
      );
    } else {
      // household → อ่านเอกสารบ้านตัวเองเท่านั้น
      if (!myHouseholdId) {
        setRows([]);
        setLoading(false);
        return;
      }
      const ref = doc(db, "households", myHouseholdId);
      unsub = onSnapshot(
        ref,
        (snap) => {
          if (!snap.exists()) {
            setRows([]);
          } else {
            const v = snap.data() as any;
            setRows([
              {
                id: snap.id,
                houseNo: v.houseNo ?? "",
                name: v.headName ?? v.name ?? "",
                soi: v.soi ?? "",
                address: v.address ?? "",
                lat: toNum(v.lat) ?? undefined,
                lng: toNum(v.lng) ?? undefined,
              },
            ]);
          }
          setLoading(false);
        },
        (e) => {
          setErr(e.message || "โหลดข้อมูลไม่สำเร็จ");
          setLoading(false);
        }
      );
    }

    return () => unsub?.();
  }, [role, community, myHouseholdId]);

  // โหลด followups 7 วันข้างหน้า: admin → ตามชุมชน, household → ของบ้านตน
  useEffect(() => {
    let unsub: (() => void) | undefined;

    const now = new Date();
    const in7 = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    if (!role) return;

    if (role === "admin") {
      if (!community) return;
      const fRef = query(
        collection(db, "followups"),
        where("community", "==", community),
        where("status", "in", ["open", "urgent"]),
        where("dueDate", ">=", Timestamp.fromDate(now)),
        where("dueDate", "<=", Timestamp.fromDate(in7))
      );
      unsub = onSnapshot(
        fRef,
        (snap) => {
          const set = new Set<string>();
          snap.docs.forEach((d) => {
            const v: any = d.data();
            const hid = String(v.householdId ?? "").trim();
            if (hid) set.add(hid);
          });
          setUrgentHH(set);
        },
        (e) => setErr(e.message || "อ่าน followups ไม่ได้")
      );
    } else {
      if (!myHouseholdId) return;
      const fRef = query(
        collection(db, "followups"),
        where("householdId", "==", myHouseholdId),
        where("status", "in", ["open", "urgent"]),
        where("dueDate", ">=", Timestamp.fromDate(now)),
        where("dueDate", "<=", Timestamp.fromDate(in7))
      );
      unsub = onSnapshot(
        fRef,
        (snap) => {
          const set = new Set<string>();
          if (snap.size > 0 && myHouseholdId) set.add(myHouseholdId);
          setUrgentHH(set);
        },
        (e) => setErr(e.message || "อ่าน followups ไม่ได้")
      );
    }

    return () => unsub?.();
  }, [role, community, myHouseholdId]);

  // จุดทั้งหมด (สำหรับ fitSmart)
  const points = useMemo<LatLngTuple[]>(
    () =>
      rows
        .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
        .map((r) => [r.lat as number, r.lng as number]),
    [rows]
  );

  // รองรับ focus มาจากหน้าอื่น (id หรือ lat/lng)
  const focusObj = useMemo(() => {
    if (!focusState) return undefined;

    const latNum = toNum((focusState as any).lat);
    const lngNum = toNum((focusState as any).lng);
    if (latNum != null && lngNum != null) {
      return { id: (focusState as any).id, lat: latNum, lng: lngNum };
    }

    const id = (focusState as any).id as string | undefined;
    if (id) {
      const h = rows.find((r) => r.id === id);
      if (h && Number.isFinite(h.lat) && Number.isFinite(h.lng)) {
        return { id, lat: h.lat as number, lng: h.lng as number };
      }
    }
    return undefined;
  }, [focusState, rows]);

  const missing = useMemo(
    () => rows.filter((r) => !Number.isFinite(r.lat) || !Number.isFinite(r.lng)),
    [rows]
  );

  const MAP_HEIGHT = fullscreen ? "100vh" : "calc(100vh - 160px)";

  const toggleFullscreen = () => {
    const el = wrapperRef.current;
    if (!document.fullscreenElement) {
      el?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch?.(() => {});
    }
  };

  return (
    <div className="min-h-screen bg-[#faf6f8] p-4">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Title + accent line */}
        <h1 className="text-xl font-bold mb-1 flex items-center gap-2">
          <span className="text-2xl">🗺️</span> แผนที่
        </h1>
        <div className="h-1 w-36 rounded-full bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400 mb-2" />

        {/* Map card */}
        <div
          className="p-[2px] rounded-3xl bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400 shadow-lg"
          ref={wrapperRef}
        >
          <div className="rounded-[22px] overflow-hidden bg-white">
            <MapContainer
              center={YALA_CENTER}
              zoom={12}
              style={{ width: "100%", height: MAP_HEIGHT }}
              maxBounds={YALA_BOUNDS}
              maxBoundsViscosity={1.0}
              minZoom={10}
            >
              <InvalidateOn dep={fullscreen} refitPoints={points} />
              {!focusObj ? <InitialFit points={points} /> : <FlyAndOpen focus={focusObj} />}

              {basemap === "osm" ? (
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              ) : (
                <TileLayer url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png" />
              )}

              {rows.map((r) => {
                if (!Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return null;
                const pos: LatLngTuple = [r.lat as number, r.lng as number];

                const isUrgent = urgentHH.has(r.id);
                const isMine = !!myHouseholdId && r.id === myHouseholdId;
                const icon = isUrgent ? RED_BLINK_PIN : isMine ? GOLD_PIN : PINK_PIN;

                return (
                  <Marker key={r.id} position={pos} icon={icon}>
                    <Popup>
                      <div className="space-y-1">
                        <div className="font-semibold text-slate-800">
                          {r.houseNo || "-"} — {r.name || "-"}
                        </div>
                        {isMine && (
                          <div className="text-xs text-amber-700 font-semibold">
                            🏠 บ้านของฉัน
                          </div>
                        )}
                        {isUrgent && (
                          <div className="text-xs text-red-600 font-semibold">
                            🚨 เคสเร่งด่วน / ใกล้กำหนดติดตาม
                          </div>
                        )}
                        {r.soi && (
                          <div className="text-xs">
                            <span className="px-2 py-0.5 rounded-full bg-pink-50 text-pink-700 ring-1 ring-pink-100">
                              ซอย {r.soi}
                            </span>
                          </div>
                        )}
                        {r.address ? (
                          <div className="text-xs text-slate-500">{r.address}</div>
                        ) : null}
                      </div>
                    </Popup>
                  </Marker>
                );
              })}

              {/* Floating controls */}
              <MapButtons
                points={points}
                basemap={basemap}
                onToggleBasemap={() => setBasemap((b) => (b === "osm" ? "light" : "osm"))}
                fullscreen={fullscreen}
                onToggleFullscreen={toggleFullscreen}
              />
            </MapContainer>
          </div>
        </div>

        {/* Missing coords summary */}
        {missing.length > 0 && (
          <div className="mt-3 text-sm text-amber-700 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-4 shadow-sm">
            บ้านที่ยังไม่มีพิกัด: <b>{missing.length}</b> หลัง
            <div className="mt-1 text-amber-700/90">
              {missing.slice(0, 6).map((m) => (
                <div key={m.id}>• {m.houseNo || "-"} — {m.name || "-"}</div>
              ))}
              {missing.length > 6 && <div>…</div>}
            </div>
          </div>
        )}

        {loading && (
          <div className="rounded-2xl bg-white p-4 shadow text-slate-500 animate-pulse">
            กำลังโหลดแผนที่…
          </div>
        )}
        {!!err && (
          <div className="rounded-2xl bg-red-50 text-red-700 p-4 shadow">
            {err}
          </div>
        )}
      </div>
    </div>
  );
}
