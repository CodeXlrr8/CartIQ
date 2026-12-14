/**
 * One-off fixture capture (Step 0 of live mode part 3).
 *
 * Performs exactly TWO real SerpApi calls:
 *   1. one google_shopping search (gl=in)
 *   2. one google_product call using the returned immersive_product_page_token (offer view)
 *
 * The raw JSON (with API keys stripped) is written to tests/fixtures/live-*.json and the
 * available field names are printed. Tests must never call the network again: they read
 * these fixtures.
 *
 * Usage: node scripts/capture-live-fixtures.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "tests", "fixtures");

const QUERY = process.argv[2] || "Sony WH-1000XM5";
const TIMEOUT_MS = 45000;

function readEnv(file) {
  const env = {};
  for (const line of readFileSync(join(root, file), "utf8").split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const at = line.indexOf("=");
    if (at < 1) continue;
    env[line.slice(0, at).trim()] = line.slice(at + 1).trim().replace(/^["']|["']$/g, "");
  }
  return env;
}

/** Remove API keys from every key and from every URL found in the payload. */
function stripKeys(value) {
  if (Array.isArray(value)) return value.map(stripKeys);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, entry] of Object.entries(value)) {
      if (/api_key/i.test(key)) continue;
      out[key] = stripKeys(entry);
    }
    return out;
  }
  if (typeof value === "string" && value.includes("api_key="))
    return value.replace(/([?&])api_key=[^&"]*/g, "$1api_key=REDACTED");
  return value;
}

async function call(params) {
  const url = new URL("https://serpapi.com/search.json");
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(`SerpApi HTTP ${response.status}: ${JSON.stringify(body)?.slice(0, 300)}`);
  if (body.error) throw new Error(`SerpApi error: ${body.error}`);
  return body;
}

function fieldsOf(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.keys(value);
}

function listFields(label, value) {
  console.log(`\n${label}:`);
  console.log(`  ${fieldsOf(value).join(", ") || "(none)"}`);
}

function report(name, payload) {
  console.log(`\n=== ${name} ===`);
  listFields("top level", payload);
  if (Array.isArray(payload.shopping_results) && payload.shopping_results[0]) {
    listFields("shopping_results[0]", payload.shopping_results[0]);
    const tokens = payload.shopping_results.filter(r => r.immersive_product_page_token).length;
    console.log(`  results: ${payload.shopping_results.length}, with immersive_product_page_token: ${tokens}`);
    const shoppingVariants = payload.shopping_results.find(r => r.variants)?.variants;
    console.log(`  variants on a shopping result: ${shoppingVariants ? "yes" : "no variants field"}`);
    const withVariants = payload.shopping_results.find(r => r.variants);
    if (withVariants) listFields("shopping_results[n].variants", withVariants.variants[0]);
  }
  const product = payload.product_results;
  if (product) {
    listFields("product_results", product);
    if (Array.isArray(product.stores)) {
      console.log(`  stores: ${product.stores.length}`);
      listFields("product_results.stores[0]", product.stores[0]);
      console.log(`  store keys union: ${[...new Set(product.stores.flatMap(fieldsOf))].join(", ")}`);
    }
    if (Array.isArray(product.variants)) {
      console.log(`  variants groups: ${product.variants.length}`);
      listFields("product_results.variants[0]", product.variants[0]);
      if (product.variants[0]?.items?.[0]) listFields("product_results.variants[0].items[0]", product.variants[0].items[0]);
    }
    listFields("product_results.price_insights", product.price_insights);
    if (product.price_insights?.stores?.[0]) listFields("product_results.price_insights.stores[0]", product.price_insights.stores[0]);
    if (product.price_insights?.stores?.[0]?.prices?.[0]) listFields("price_insights.stores[0].prices[0]", product.price_insights.stores[0].prices[0]);
    if (Array.isArray(product.user_reviews)) {
      console.log(`  user_reviews: ${product.user_reviews.length}`);
      listFields("product_results.user_reviews[0]", product.user_reviews[0]);
    }
    if (Array.isArray(product.specifications)) {
      console.log(`  specifications: ${product.specifications.length}`);
      listFields("product_results.specifications[0]", product.specifications[0]);
    }
    if (Array.isArray(product.about_the_product?.features)) listFields("about_the_product.features[0]", product.about_the_product.features[0]);
    if (Array.isArray(product.ratings)) listFields("product_results.ratings[0]", product.ratings[0]);
    if (Array.isArray(product.more_options)) listFields("product_results.more_options[0]", product.more_options[0]);
    if (Array.isArray(product.variant_thumbnails)) listFields("product_results.variant_thumbnails[0]", product.variant_thumbnails[0]);
    if (Array.isArray(product.product_attributes)) listFields("product_results.product_attributes[0]", product.product_attributes[0]);
  }
}

function check(name, payload) {
  const product = payload.product_results ?? {};
  const store = product.stores?.[0] ?? {};
  const insight = product.price_insights ?? {};
  const wanted = {
    stores: Array.isArray(product.stores),
    variants: Array.isArray(product.variants),
    price_insights: !!product.price_insights,
    "price_insights history": !!(insight.stores?.[0]?.prices?.length || insight.price_history),
    user_reviews: Array.isArray(product.user_reviews),
    rating: "rating" in product,
    reviews: "reviews" in product,
    "old_price/extracted_old_price (store)": "old_price" in store || "extracted_old_price" in store,
    "old_price (product)": "old_price" in product || "extracted_old_price" in product,
    thumbnail: "thumbnail" in product || "thumbnails" in product || "thumbnail" in store,
    specifications: Array.isArray(product.specifications),
  };
  console.log(`\n--- field check (${name}) ---`);
  for (const [key, present] of Object.entries(wanted)) console.log(`  ${present ? "YES" : "no "}  ${key}`);
}

const key = readEnv(".env.local").SERPAPI_KEY;
if (!key) throw new Error("SERPAPI_KEY missing from .env.local");
const base = { api_key: key, gl: "in", hl: "en" };

console.log(`1/2 google_shopping search for ${JSON.stringify(QUERY)} (gl=in)…`);
const search = await call({ ...base, engine: "google_shopping", q: QUERY });
const results = Array.isArray(search.shopping_results) ? search.shopping_results : [];
const target = results.find(r => r.immersive_product_page_token && r.title) ?? results.find(r => r.immersive_product_page_token);
if (!target?.immersive_product_page_token) throw new Error("No immersive_product_page_token in the shopping results.");
console.log(`   picked: ${target.title} (product_id ${target.product_id ?? "?"})`);

console.log("2/2 google_product offer view using the immersive_product_page_token…");
const product = await call({ ...base, engine: "google_product", page_token: target.immersive_product_page_token });

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "live-search.json"), JSON.stringify(stripKeys(search), null, 2) + "\n");
writeFileSync(join(outDir, "live-product.json"), JSON.stringify(stripKeys(product), null, 2) + "\n");
console.log(`\nSaved tests/fixtures/live-search.json and tests/fixtures/live-product.json for ${JSON.stringify(QUERY)}.`);

report("live-search.json", search);
report("live-product.json", product);
check("live-search.json", search);
check("live-product.json", product);
