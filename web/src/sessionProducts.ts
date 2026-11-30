/**
 * Session scanner configuration (create-label task 18.5, Requirement 19, design D17).
 *
 * The Fragment's Product_ID extends the existing scanner catalog for one page visit; there is
 * no second catalog. The Scan_Page passes `configuration` to `createScanner` unchanged, so the
 * catalog check and the 2-in-a-row rule apply to the Fragment's ID like any other (19.5).
 * The race page does not use this module (Decision 22).
 *
 * Pure: imports only `./config` and `./fragment` (Requirement 18.6). Nothing is kept in
 * persistent browser storage (19.6); the result lives as long as the caller holds it.
 */
import { PRODUCTS, SCANNER_CONFIGURATION, type Product } from './config'
import { parseFragment } from './fragment'

/** The Scanner_Configuration type, taken from `config.ts` so this module imports nothing else. */
type ScannerConfiguration = typeof SCANNER_CONFIGURATION

/** Product_ID 0 is reserved and is never in a session catalog (19.4). */
const RESERVED_ID = 0

export interface SessionProducts {
  /** The base configuration with the Fragment's Product_ID added to `productCatalog`. */
  readonly configuration: ScannerConfiguration
  /** The parsed Fragment as `{ id, name }`, or null. */
  readonly fragmentProduct: Product | null
  /** Base product name for a base ID (`config.ts` names win), else the Fragment name for its ID. */
  nameOf(id: number): string | undefined
}

export interface SessionProductsBase {
  readonly products: readonly Product[]
  readonly configuration: ScannerConfiguration
}

export function sessionProducts(
  hash: string,
  base: SessionProductsBase = { products: PRODUCTS, configuration: SCANNER_CONFIGURATION },
): SessionProducts {
  const parsed = parseFragment(hash)
  const fragmentProduct: Product | null = parsed ? Object.freeze({ id: parsed.id, name: parsed.name }) : null

  const ids = new Set<number>(base.configuration.productCatalog)
  if (fragmentProduct) ids.add(fragmentProduct.id)
  ids.delete(RESERVED_ID)
  const productCatalog = Object.freeze(ids) as ReadonlySet<number>

  const configuration: ScannerConfiguration = Object.freeze({
    productCatalog,
    confirmationCount: base.configuration.confirmationCount,
  })

  // First match wins, as in `productName`; a base name wins over the Fragment name.
  const names = new Map<number, string>()
  for (const product of base.products) if (!names.has(product.id)) names.set(product.id, product.name)
  if (fragmentProduct && !names.has(fragmentProduct.id)) names.set(fragmentProduct.id, fragmentProduct.name)

  return Object.freeze({
    configuration,
    fragmentProduct,
    nameOf(id: number): string | undefined {
      return names.get(id)
    },
  })
}
