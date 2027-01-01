> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 07 | Monitoring / retailer integrations

### Stage 0: retailer discovery (do this before building each adapter)
1. Identify official release feed, permitted retailer listing, sitemap, announcement page or API that actually represents the desired products. Prefer official approved feeds/APIs over HTML. Determine region, currency, category, variant IDs and availability semantics.
2. Review terms, robots directives, rate limits and permissions for the intended automated access. Obtain permission where needed. If prohibited, require authentication not authorized for this use, or blocked by bot protection, pause and use official feeds/retailer alerts or request access. Robots alone is not permission.
3. Create a source capability matrix: stable product IDs? colors? size availability? completeness/pagination? last modified? permitted interval? Record the reviewed date and sample fixture. Do not assume endpoint URLs or current retailer policies from this plan.
4. Inspect a permitted sample manually; store only sanitized minimal fixtures that you are allowed to keep. Avoid raw credentials and unnecessary copied assets. Choose static JSON-LD/approved feed/HTML first; use Playwright only for approved JavaScript rendering if necessary.

### Candidate source backlog (not validated)
| Retailer | First integration question | Planned scope |
| --- | --- | --- |
| Fabletics | Is there a permitted public US men's new arrivals source with stable style/color IDs? | Start here; new products first, sizes only if reliably reported |
| Nike | Can an official release/launch feed or approved listing provide stable style/color IDs? | Separate upcoming release vs observed drop; no login automation |
| New Balance | Is there an approved US new arrivals/launch listing with stable style IDs? | New releases/colorways; restock capability TBD |
| UGG | Which permitted US new arrival source supports relevant footwear and sizes? | New product first; variants only if reliable |

### Adapter interface and normalization
```ts
interface AdapterContext {
  sourceId: string; approvedUrl: string;
  region: string; maxPages: number; timeoutMs: number;
  signal: AbortSignal;
}
interface Observation {
  externalProductId: string; canonicalUrl: string;
  name: string; category?: string;
  externalColorId?: string; color?: string; imageUrl?: string;
  variants: Array<{
    externalVariantId: string; sizeLabel?: string;
    availability: 'IN_STOCK' | 'OUT_OF_STOCK' | 'UNKNOWN';
    priceMinor?: number; currency?: string;
  }>;
}
interface ScanResult {
  observations: Observation[];
  complete: boolean; parserVersion: string;
  fetchedAt: string; warnings: string[];
}
interface RetailerAdapter {
  slug: string;
  fetchAndParse(ctx: AdapterContext): Promise<ScanResult>;
}
```
Register adapters in a trusted allowlist: `fabletics`, `nike`, `new-balance`, `ugg`. A source is not an arbitrary URL entered from the browser. Configure exact allowed origins/paths, pagination bounds and capability flags in reviewed code/config. Normalization trims whitespace, standardizes case only where proven safe, converts currency without floating-point rounding ambiguity, keeps source IDs intact and validates URL hosts. Use canonical product URL rather than tracking links; exclude personal tracking parameters.

### Fetch pipeline
- [ ] Start with native `fetch` and AbortController; accept valid content types, enforce body and page limits, timeout (initial 20s HTTP, 60s browser total), redirect policy and domain rate limit. Use conditional requests (ETag/Last-Modified) when source supports them. 304 means unchanged/healthy, not empty catalog.
- [ ] Parse source-specific structured data or allowed HTML using Cheerio. Validate observations with Zod. Use exact IDs from approved data; if stable ID unavailable, flag unsupported rather than guessing identity by product title.
- [ ] Where an approved page needs a browser, run Playwright Chromium in isolated non-root process/container with sandbox and restrictive egress; use fresh contexts and deterministic waits for expected listing. Limit concurrent browser jobs to one initially, cap resources, and close context/browser on failure. Do not bypass captchas, rate limits, access controls or authentication barriers.
- [ ] Follow pagination only to approved hosts/paths and stop at configured bound (initial 3 pages if source permits). A truncated listing is not complete. Record completeness and warnings; don't infer product removal or stock transition from absent items.
- [ ] Gate on expected page signature, minimum valid count or explicitly verified empty listing, schema, and suspicious count drop versus baseline. Reject challenge page, missing content, malformed variants or unexpected locale. Quarantine partial/invalid scans and notify operator; no false events.
- [ ] Adapter test suite: known listing, pagination, reordered cards, title edit, new product, new color, OOS -> in stock, unknown stock, malformed HTML, challenge response and HTTP errors. Each adapter has its own fixtures and README.

### Event/diff rules and idempotency
| Scenario | Expected behavior |
| --- | --- |
| First valid complete scan | Persist catalog + source baseline; no drop/restock event |
| New product identity after baseline | `NEW_PRODUCT`; suppress additional color alerts for its initial colorways |
| Existing product, new stable colorway | `NEW_COLORWAY` once, only if source supports color identity |
| Same item reordered or renamed | Update metadata, no drop |
| Confirmed OOS -> in stock (same variant) | `RESTOCK`; increment variant's stock-transition revision |
| Unknown -> in stock / variant never seen | No restock; establish observation without claiming an OOS transition |
| One item absent / listing partial | No OOS or deletion inference; status is stale/unknown |
| Product seen earlier via another source | Record source membership; avoid global duplicate drop intent unless explicitly separate region/event policy |
| Source failure or changed structure | Record health/error, leave confirmed states untouched, no alert |

Use durable keys, not time-based guesses: `new-product/<retailer>/<region>/<product-id>`; `new-color/<product-domain-id>/<color-id>`; `restock/<variant-domain-id>/<revision>`. Hash stable components if IDs contain separators or are large; construct canonical encoding. Unique constraint in `events` is final dedupe guard. A variant may change more than once; revision distinguishes real repeated restocks. Track last confirmed observation and timestamp separate from most recent unknown observation; no restock based on a stale OOS state (initial freshness threshold 2 successful eligible intervals, configurable). Never compare different market inventories.
