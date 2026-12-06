"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES, type Category } from "@/lib/labels";
import { CATEGORY_TINTS, CategoryIcon } from "@/components/tools/CategoryIcon";

type Tile = { key: string; name: string; photoUrl: string | null; category: Category };

// Below 1024px the collage is a compact one-row strip; on wide screens it is a 2x2 staggered grid.
const SHAPES = ["aspect-[4/5] lg:aspect-[4/5]", "aspect-[4/5] lg:aspect-square", "aspect-[4/5] lg:aspect-square", "aspect-[4/5] lg:aspect-[4/5]"];

/** Collage of up to four catalogue photos from the public listing. Falls back to category tiles. */
export function HeroCollage() {
  const tools = useQuery(api.tools.listPublic);
  let tiles: Tile[] | null = null;
  if (tools !== undefined) {
    // Pick photos from distinct tool names so the collage never shows near-duplicates.
    const seen = new Set<string>();
    tiles = [];
    for (const t of tools) {
      if (!t.photoUrl || seen.has(t.name)) continue;
      seen.add(t.name);
      tiles.push({ key: t._id, name: t.name, photoUrl: t.photoUrl, category: t.category });
      if (tiles.length === 4) break;
    }
    if (tiles.length < 4) {
      for (const c of CATEGORIES) {
        if (tiles.length === 4) break;
        tiles.push({ key: `cat-${c}`, name: "", photoUrl: null, category: c });
      }
    }
  }

  return (
    <div className="grid grid-cols-4 gap-2 sm:gap-4 lg:grid-cols-2" aria-label="A few tools neighbors are sharing" role="group">
      {(tiles ?? ([null, null, null, null] as Array<Tile | null>)).map((tile, i) => {
        const offset = i % 2 === 1 ? "lg:mt-10" : "";
        const base = `relative overflow-hidden rounded-lg shadow-sm ring-1 lg:rounded-xl lg:shadow-md ring-line ${SHAPES[i]} ${offset}`;
        if (!tile) return <div key={i} aria-hidden="true" className={`${base} animate-pulse bg-line/70 motion-reduce:animate-none`} />;
        return tile.photoUrl ? (
          <div key={tile.key} className={`${base} bg-line`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URL; unoptimized by design */}
            <img src={tile.photoUrl} alt={tile.name} decoding="async" className="h-full w-full object-cover" />
            <span className="absolute bottom-2 left-2 max-w-[85%] max-sm:hidden truncate rounded-full bg-panel/95 px-2.5 py-0.5 text-[0.75rem] font-medium leading-5 text-ink shadow-sm">
              {tile.name}
            </span>
          </div>
        ) : (
          <div key={tile.key} aria-hidden="true" className={`${base} flex items-center justify-center ${CATEGORY_TINTS[tile.category]}`}>
            <CategoryIcon category={tile.category} className="h-8 w-8 opacity-80 lg:h-12 lg:w-12" />
          </div>
        );
      })}
    </div>
  );
}
