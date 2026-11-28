import { config } from "dotenv";
import { getCreatorCounts } from "../lib/db/queries/crm-creators";
import { confirmedOf } from "../lib/domain/creators-bet";

config({ path: ".env.local" });

async function main() {
  const counts = await getCreatorCounts({ eventId: "saarang-2027" } as never);
  console.log("getCreatorCounts returns:", JSON.stringify(counts));
  console.log("confirmedOf reads:", confirmedOf(counts));
}

void main();