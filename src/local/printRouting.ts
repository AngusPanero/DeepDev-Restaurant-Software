import type { DraftLine, DeviceMenu, PrintStation, PrintingConfig, PrintingPrinter } from "./deviceApi";

// ─────────────────────────────────────────────────────────────────────────────
// "Se imprime en…": a qué comandera va cada estación de la comanda que se está
// armando. Es la misma lógica que el servidor (back: utils/printRouting.js),
// solo para mostrarlo antes de enviar. Lo que vale es lo que decide el servidor.
//
// Orden: lo elegido a mano → regla fija del dueño (planta + estación) → de esa
// estación en esa planta → de esa estación en todas → "general" en esa planta →
// "general" en todas → la de por defecto → cualquiera. Si en un nivel hay varias
// y no hay una sola principal, se toma la primera y se ofrece elegir.
// Más adelante (sin internet) esto mismo decide a qué impresora mandar por la red local.
// ─────────────────────────────────────────────────────────────────────────────
export interface PrintTarget {
    station: PrintStation;
    printer: PrintingPrinter | null;
    how: "auto" | "regla" | "manual" | "defecto" | "sin_impresora";
    options: PrintingPrinter[]; // a cuáles se puede cambiar (todas las que atienden esa estación, más las generales)
    ambiguous: boolean;         // varias del mismo tipo en la planta y ninguna principal
}

const STATIONS: PrintStation[] = ["cocina", "barra"];

export function resolvePrinter(cfg: PrintingConfig, floorKey: string | null | undefined, station: PrintStation, overrideId?: string) {
    const list = cfg.printers;
    const byId = (id: string | null | undefined) => list.find((p) => p.id === id);
    const forced = byId(overrideId);
    if (forced) return { printer: forced, how: "manual" as const, ambiguous: false };
    const rule = cfg.routes.find((r) => r.floorKey === floorKey && r.station === station);
    const ruled = byId(rule?.printerId);
    if (ruled) return { printer: ruled, how: "regla" as const, ambiguous: false };

    const onFloor = (p: PrintingPrinter) => !!floorKey && p.floorKeys.includes(floorKey);
    const allFloors = (p: PrintingPrinter) => p.floorKeys.length === 0;
    const tiers = [
        list.filter((p) => p.station === station && onFloor(p)),
        list.filter((p) => p.station === station && allFloors(p)),
        list.filter((p) => p.station === "general" && onFloor(p)),
        list.filter((p) => p.station === "general" && allFloors(p)),
    ];
    for (const tier of tiers) {
        if (!tier.length) continue;
        if (tier.length === 1) return { printer: tier[0], how: "auto" as const, ambiguous: false };
        const primaries = tier.filter((p) => p.primary);
        if (primaries.length === 1) return { printer: primaries[0], how: "auto" as const, ambiguous: false };
        return { printer: tier[0], how: "auto" as const, ambiguous: true };
    }
    const fallback = byId(cfg.defaultPrinterId) ?? list[0];
    return fallback ? { printer: fallback, how: "defecto" as const, ambiguous: false } : { printer: null, how: "sin_impresora" as const, ambiguous: false };
}

// Estaciones que tiene la comanda en armado (por la estación de cada plato en la carta)
export function draftStations(draft: DraftLine[], menu: DeviceMenu): PrintStation[] {
    const found = new Set<PrintStation>();
    for (const d of draft) {
        if (d.res) { found.add("cocina"); continue; }
        const item = menu.items.find((i) => i.id === d.itemId);
        found.add(item?.station === "barra" ? "barra" : "cocina");
    }
    return STATIONS.filter((s) => found.has(s));
}

export function printTargets(draft: DraftLine[], menu: DeviceMenu, floorKey: string | null | undefined, picks: Partial<Record<PrintStation, string>>): PrintTarget[] {
    const cfg = menu.printing;
    if (!cfg || !cfg.printers.length) return [];
    return draftStations(draft, menu).map((station) => {
        const r = resolvePrinter(cfg, floorKey, station, picks[station]);
        const options = cfg.printers.filter((p) => p.station === station || p.station === "general");
        return { station, printer: r.printer, how: r.how, options: options.length ? options : cfg.printers, ambiguous: r.ambiguous };
    });
}

// Firma de una línea para reconocer repetidos (igual que el back): mismo producto con
// las mismas opciones, o el mismo menú
export function draftSig(d: DraftLine): string | null {
    if (d.res) return null; // extras del menú especial: no se comparan
    if (d.set) return `set:${d.set.setId}`;
    const opts = d.options.flatMap((o) => o.optionKeys.map((k) => `${o.groupKey}.${k}`)).sort().join(",");
    return `item:${d.itemId}|${opts}`;
}