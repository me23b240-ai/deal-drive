import { CARD } from "./styles";

type Bar = { id: string; name: string; start: string; end: string; mine: boolean };
const ms = (d: string): number => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const WEEK = 7 * 86_400_000;

export function TimelineStrip({ fests, event }: { fests: Bar[]; event: { name: string; start: string | null; end: string | null } }) {
  if (!event.start || !event.end) return null;
  const bars = fests.filter((f) => f.start && f.end).sort((a, b) => a.start.localeCompare(b.start));
  if (bars.length === 0) return null;
  const all = [...bars.flatMap((b) => [ms(b.start), ms(b.end)]), ms(event.start), ms(event.end)];
  const min = Math.min(...all) - WEEK;
  const max = Math.max(...all) + WEEK;
  const pct = (d: string): number => ((ms(d) - min) / (max - min)) * 100;
  const rowH = 22;
  return (
    <section className={`${CARD} p-4`} aria-label="Fest timeline">
      <h2 className="mb-3 text-sm font-semibold">Timeline</h2>
      <div role="img" aria-label={`${bars.length} peer fests plotted against ${event.name}`} className="relative overflow-hidden rounded-lg border border-border bg-background" style={{ height: (bars.length + 1) * rowH + 8 }}>
        <div className="absolute inset-y-0 bg-accent/20" style={{ left: `${pct(event.start)}%`, width: `${Math.max(1, pct(event.end) - pct(event.start))}%` }} title={event.name} />
        <span className="absolute top-1 text-[10px] font-medium text-accent" style={{ left: `calc(${pct(event.start)}% + 4px)` }}>
          {event.name}
        </span>
        {bars.map((b, i) => (
          <div
            key={b.id}
            className={`absolute h-4 truncate rounded px-1 text-[10px] leading-4 ${b.mine ? "bg-prospective/30 text-foreground" : "bg-border text-muted"}`}
            style={{ top: (i + 1) * rowH, left: `${pct(b.start)}%`, width: `${Math.max(3, pct(b.end) - pct(b.start))}%` }}
            title={`${b.name}: ${b.start} to ${b.end}`}
          >
            {b.name}
          </div>
        ))}
      </div>
    </section>
  );
}