import { jsonOk } from "@/lib/api-response";
import {
  CARDANO_NETWORK,
  EXPORTPROOF_METADATA_LABEL,
  isBlockfrostConfigured,
} from "@/lib/cardano";
import { isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  return jsonOk({
    status: "ok",
    service: "exportproof",
    cardanoNetwork: CARDANO_NETWORK,
    metadataLabel: EXPORTPROOF_METADATA_LABEL,
    integrations: {
      supabaseConfigured: isSupabaseConfigured(),
      blockfrostConfigured: isBlockfrostConfigured(),
    },
    timestamp: new Date().toISOString(),
  });
}
