import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

/** OpenNext adapter settings for Cloudflare Workers (experimental – see docs/DEPLOYMENT.md). */
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
