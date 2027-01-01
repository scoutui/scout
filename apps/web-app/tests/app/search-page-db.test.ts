import { afterEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactNode } from "react";
import { componentKey } from "@scoutui/scan-format";
import { PostgresDriver, type StorageDriver } from "@scoutui/web-shared";
import { artifact, component, packageExport, resolvedAt } from "../../../../packages/web-shared/tests/helpers/builders.ts";
import { publishScan } from "../../src/lib/scan-projection.ts";
import SearchPage from "../../src/app/search/page.tsx";
import { SearchResults } from "../../src/components/search/search-results.tsx";
import { withReadModelDatabase } from "../helpers/read-model-db.ts";

const { DATABASE_URL: databaseUrl } = process.env;

let driver: StorageDriver;
let database: unknown;
vi.mock("@/lib/storage", () => ({ getStorage: () => driver }));
vi.mock("@/db/client", () => ({ getPool: () => database }));

type Props = Parameters<typeof SearchResults>[0];

function resultsProps(node: ReactNode): Props | undefined {
  if (Array.isArray(node)) return node.map(resultsProps).find(Boolean);
  if (!isValidElement<Props & { children?: ReactNode }>(node)) return undefined;
  return node.type === SearchResults ? node.props : resultsProps(node.props.children);
}

afterEach(() => vi.restoreAllMocks());

describe.skipIf(!databaseUrl)("SearchPage's reads", () => {
  const shared = component(packageExport("@sample/core", "Button"));
  const other = component(packageExport("@sample/extra", "Card"));

  it("gives each matching shared component its uses in every repo's latest scan, and nothing that doesn't match", async () => {
    await withReadModelDatabase(async pool => {
      for (const [repoId, uses] of [["acme/shop", 2], ["acme/admin", 3]] as const) {
        await publishScan(pool, artifact({
          repoId, scanId: repoId, scannedAt: "2026-06-01T00:00:00Z", components: [shared, other],
          occurrences: [shared, other].flatMap(c => Array.from({ length: uses }, (_, i) => resolvedAt(c, "src/app.tsx", i + 1))),
        }), { uploadedByUserId: null });
      }
      driver = new PostgresDriver(pool);
      database = pool;
      const digests = vi.spyOn(PostgresDriver.prototype, "listScanDigests");

      const props = resultsProps(await SearchPage({ searchParams: Promise.resolve({ q: "button" }) }));

      expect(props?.holdings).toEqual({ [componentKey(shared.identity)]: { "acme/shop": 2, "acme/admin": 3 } });
      expect(props?.components.map(c => c.displayName)).toEqual(["Button"]);
      expect(props?.loadedQuery).toBe("button");
      expect(digests).toHaveBeenCalledWith(undefined, { latestOnly: true, componentIds: [shared.id] });

      const empty = resultsProps(await SearchPage({ searchParams: Promise.resolve({}) }));
      expect(empty).toMatchObject({ components: [], packages: [], holdings: {} });
    });
  });
});
