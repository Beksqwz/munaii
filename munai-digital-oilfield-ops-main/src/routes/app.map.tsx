import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { wellsApi, type ApiWell } from "@/lib/api";
import { Crosshair, Loader2, MapPin, Plus, ZoomIn, ZoomOut } from "lucide-react";

export const Route = createFileRoute("/app/map")({
  head: () => ({ meta: [{ title: "Карта скважин - MUNAI" }] }),
  component: MapPage,
});

const colorByStatus: Record<string, string> = {
  active: "var(--color-success)",
  warning: "var(--color-warning)",
  inactive: "var(--color-muted-foreground)",
  broken: "var(--color-destructive)",
};

const statusLabels: Record<string, string> = {
  active: "Активные",
  warning: "Внимание",
  broken: "Авария",
  inactive: "Неактивные",
};

const tileSize = 256;

function lonLatToTile(lng: number, lat: number, zoom: number) {
  const latRad = (lat * Math.PI) / 180;
  const scale = 2 ** zoom;
  return {
    x: ((lng + 180) / 360) * scale,
    y: ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale,
  };
}

function tileToLonLat(x: number, y: number, zoom: number) {
  const scale = 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

function getMapCenter(wells: ApiWell[]) {
  if (!wells.length) return { lat: 43.65, lng: 52.88 };
  return {
    lat: wells.reduce((sum, well) => sum + well.lat, 0) / wells.length,
    lng: wells.reduce((sum, well) => sum + well.lng, 0) / wells.length,
  };
}

function MapPage() {
  const [selected, setSelected] = useState<ApiWell | null>(null);
  const [zoom, setZoom] = useState(11);

  const { data: wells = [], isLoading } = useQuery({
    queryKey: ["wells-map"],
    queryFn: () => wellsApi.list(),
    refetchInterval: 30000,
  });

  const center = useMemo(() => getMapCenter(wells), [wells]);
  const projected = useMemo(() => {
    const centerTile = lonLatToTile(center.lng, center.lat, zoom);
    const viewport = { width: 920, height: 575 };
    return wells.map((well) => {
      const point = lonLatToTile(well.lng, well.lat, zoom);
      return {
        ...well,
        mapX: viewport.width / 2 + (point.x - centerTile.x) * tileSize,
        mapY: viewport.height / 2 + (point.y - centerTile.y) * tileSize,
      };
    });
  }, [center.lat, center.lng, wells, zoom]);

  const tiles = useMemo(() => {
    const centerTile = lonLatToTile(center.lng, center.lat, zoom);
    const baseX = Math.floor(centerTile.x);
    const baseY = Math.floor(centerTile.y);
    const centerOffsetX = (centerTile.x - baseX) * tileSize;
    const centerOffsetY = (centerTile.y - baseY) * tileSize;
    const items: Array<{
      key: string;
      x: number;
      y: number;
      left: number;
      top: number;
      url: string;
    }> = [];

    for (let dx = -3; dx <= 3; dx += 1) {
      for (let dy = -3; dy <= 3; dy += 1) {
        const x = baseX + dx;
        const y = baseY + dy;
        if (x < 0 || y < 0 || y >= 2 ** zoom) continue;
        const wrappedX = ((x % 2 ** zoom) + 2 ** zoom) % 2 ** zoom;
        items.push({
          key: `${zoom}-${wrappedX}-${y}`,
          x: wrappedX,
          y,
          left: 460 + dx * tileSize - centerOffsetX,
          top: 287.5 + dy * tileSize - centerOffsetY,
          url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${y}.png`,
        });
      }
    }
    return items;
  }, [center.lat, center.lng, zoom]);

  const bounds = useMemo(() => {
    const centerTile = lonLatToTile(center.lng, center.lat, zoom);
    const nw = tileToLonLat(
      centerTile.x - 920 / 2 / tileSize,
      centerTile.y - 575 / 2 / tileSize,
      zoom,
    );
    const se = tileToLonLat(
      centerTile.x + 920 / 2 / tileSize,
      centerTile.y + 575 / 2 / tileSize,
      zoom,
    );
    return `${nw.lat.toFixed(4)}, ${nw.lng.toFixed(4)} - ${se.lat.toFixed(4)}, ${se.lng.toFixed(4)}`;
  }, [center.lat, center.lng, zoom]);

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold">GIS-карта скважин</h1>
          <p className="text-sm text-muted-foreground mt-1">
            OpenStreetMap, WGS84-координаты, PostGIS-индекс · {wells.length} скважин
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setZoom((value) => Math.max(7, value - 1))}
            aria-label="Уменьшить масштаб"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <div className="h-10 min-w-14 rounded-md border border-border grid place-items-center text-sm font-semibold">
            z{zoom}
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setZoom((value) => Math.min(15, value + 1))}
            aria-label="Увеличить масштаб"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-xs">
        {Object.entries(statusLabels).map(([status, label]) => (
          <div
            key={status}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-card border border-border"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ background: colorByStatus[status] }}
            />{" "}
            {label}
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div
          className="lg:col-span-2 relative rounded-lg border border-border bg-card overflow-hidden"
          style={{ aspectRatio: "16/10" }}
        >
          <div className="absolute inset-0 bg-muted" />
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              draggable={false}
              className="absolute h-64 w-64 select-none"
              style={{ left: tile.left, top: tile.top }}
            />
          ))}
          <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(to_right,oklch(0_0_0/.08)_1px,transparent_1px),linear-gradient(to_bottom,oklch(0_0_0/.08)_1px,transparent_1px)] [background-size:64px_64px]" />
          <div className="absolute top-3 left-3 text-xs bg-card/90 backdrop-blur px-3 py-1.5 rounded-md border border-border flex items-center gap-2">
            <Crosshair className="h-3.5 w-3.5" />
            {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
          </div>
          <div className="absolute bottom-3 left-3 text-[11px] bg-card/90 backdrop-blur px-3 py-1.5 rounded-md border border-border">
            BBOX: {bounds}
          </div>
          <a
            className="absolute bottom-3 right-3 text-[11px] bg-card/90 backdrop-blur px-2 py-1 rounded border border-border"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap
          </a>
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/30 backdrop-blur-sm">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          )}
          {projected.map((well) => (
            <button
              key={well.id}
              onClick={() => setSelected(well)}
              className="absolute -translate-x-1/2 -translate-y-full group"
              style={{ left: well.mapX, top: well.mapY }}
              aria-label={well.code}
            >
              <MapPin
                className="h-7 w-7 drop-shadow"
                fill={colorByStatus[well.status]}
                style={{ color: colorByStatus[well.status] }}
              />
              {(well.status === "warning" || well.status === "broken") && (
                <span
                  className="absolute left-1/2 top-4 h-4 w-4 -translate-x-1/2 rounded-full animate-ping opacity-70"
                  style={{ background: colorByStatus[well.status] }}
                />
              )}
              <span className="absolute left-6 top-1/2 -translate-y-1/2 text-[10px] font-semibold whitespace-nowrap opacity-0 group-hover:opacity-100 transition bg-card border border-border px-2 py-0.5 rounded">
                {well.code}
              </span>
            </button>
          ))}
        </div>

        <div className="rounded-lg border border-border bg-card p-5">
          {selected ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-lg">{selected.code}</div>
                  <div className="text-xs text-muted-foreground">{selected.name}</div>
                </div>
                <StatusBadge status={selected.status} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ["Координаты", `${selected.lat.toFixed(5)}, ${selected.lng.toFixed(5)}`],
                  ["Добыча/24ч", `${selected.production24h} м³`],
                  ["Температура", `${selected.temperature} °C`],
                  ["P внутри НКТ", `${selected.tubing_internal_p} атм`],
                  ["P снаружи НКТ", `${selected.tubing_external_p} атм`],
                  ["Затрубное", `${selected.annulus_p} атм`],
                  ["Качаний/мин", `${selected.pump_strokes}`],
                  ["Оператор", selected.operator_name ?? "не назначен"],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-muted/50 p-3">
                    <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
                    <div className="text-sm font-semibold mt-0.5">{value}</div>
                  </div>
                ))}
              </div>
              {selected.last_report && (
                <div className="text-xs text-muted-foreground">
                  Последний замер: {selected.last_report}
                </div>
              )}
              <Link
                to="/app/reports/new"
                onClick={() => localStorage.setItem("munai_prefill_well_id", selected.id)}
              >
                <Button className="w-full h-11">
                  <Plus className="h-4 w-4 mr-2" /> Создать отчет
                </Button>
              </Link>
            </div>
          ) : (
            <div className="text-center text-sm text-muted-foreground py-12">
              Выберите скважину на GIS-карте,
              <br /> чтобы открыть параметры и последние замеры.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
