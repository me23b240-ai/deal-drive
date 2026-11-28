"use client";

import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import * as ScraperModule from "@/components/peerfest/FestScraper";
import { BTN } from "./styles";
import { Modal } from "./ui";

type ScraperProps = { role: "head" | "coordinator"; fests: { id: string; name: string }[] };
const loaded = ScraperModule as unknown as { FestScraper?: ComponentType<ScraperProps>; default?: ComponentType<ScraperProps> };
const FestScraper = (loaded.FestScraper ?? loaded.default) as ComponentType<ScraperProps>;

/** Opens the existing fest-link scraper in a dialog on this page. Closing it refreshes the list. */
export function ScrapeDialog({ fests, locked }: { fests: { id: string; name: string }[]; locked: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const none = fests.length === 0;
  return (
    <>
      <button type="button" className={BTN} disabled={locked || none} title={none ? "Claim a fest first" : undefined} onClick={() => setOpen(true)}>
        Add sponsors from a link
      </button>
      <Modal
        open={open}
        wide
        title="Add sponsors from a link"
        onClose={() => {
          setOpen(false);
          router.refresh();
        }}
      >
        <FestScraper role="coordinator" fests={fests} />
      </Modal>
    </>
  );
}