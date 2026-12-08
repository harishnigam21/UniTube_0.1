import type { CSSProperties } from "react";

export const chartTypes = {
  bar: "Bar chart",
  point: "Point chart",
  line: "Line chart",
  pie: "Pie chart",
};
export type ChartType = keyof typeof chartTypes;

const number = new Intl.NumberFormat("en-IN");
const percent = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });
const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const palette = ["#4679d6", "#178976", "#bd6431", "#9960b8", "#a98016", "#b74b6e", "#667487"];
const namedSliceLimit = palette.length - 1;

export default function ActivityChart({ type, metric, data }: {
  type: ChartType;
  metric: string;
  data: Array<{ date: string; count: number }>;
}) {
  const entries = data.map(({ date, count }) => ({ date, label: dateLabel.format(new Date(date)), count }));
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  const highest = Math.max(1, ...entries.map((entry) => entry.count));
  const positions = entries.map((entry, index) => ({
    x: (index + 0.5) * 100 / entries.length,
    y: (1 - entry.count / highest) * 100,
  }));
  const dateStep = Math.max(1, Math.ceil(entries.length / 4));
  const polygon = type === "line" && positions.length > 1
    ? [
        ...positions.map(({ x, y }) => `${x}% ${y}%`),
        ...positions.slice().reverse().map(({ x, y }) => `${x}% calc(${y}% + 2px)`),
      ].join(", ")
    : "";

  const activeDays = type === "pie" ? entries.filter((entry) => entry.count > 0).sort((a, b) =>
    b.count - a.count || a.date.localeCompare(b.date)
  ) : [];
  const remaining = activeDays.slice(namedSliceLimit);
  const slices = remaining.length > 1
    ? [...activeDays.slice(0, namedSliceLimit), { label: "Other days", count: remaining.reduce((sum, entry) => sum + entry.count, 0) }]
    : activeDays;
  let end = 0;
  const stops = slices.map((slice, index) => {
    const start = end;
    end += 100 * slice.count / total;
    return `${palette[index]} ${start}% ${index === slices.length - 1 ? 100 : end}%`;
  });

  return <div className="studio-activity-chart" role="group" aria-label={`${metric} · ${chartTypes[type]}`}>
    {!total && <p className="studio-note">No {metric.toLowerCase()} in this date range.</p>}
    {type === "pie" ? (total > 0 && <div className="studio-pie-layout">
      <div className="studio-pie" aria-hidden="true" style={{ background: `conic-gradient(${stops.join(", ")})` }} />
      <ul className="studio-pie-legend" aria-label={metric + " share by day"}>
        {slices.map((slice, index) => <li key={slice.label}>
          <span className="studio-pie-swatch" aria-hidden="true" style={{ backgroundColor: palette[index] }} />
          <span>{slice.label}</span>
          <span>{number.format(slice.count)} · {percent.format(slice.count / total)}</span>
        </li>)}
      </ul>
    </div>) : <div className="studio-chart-scroll">
      <div className="studio-time-chart" style={{ "--studio-day-count": entries.length } as CSSProperties}>
        <ol className="studio-chart" style={{ gridTemplateColumns: `repeat(${entries.length}, minmax(0, 1fr))` }} aria-hidden="true">
          {entries.map((entry, index) => {
            const showDate = index === entries.length - 1 || (index % dateStep === 0 && entries.length - 1 - index >= dateStep / 2);
            return <li key={entry.date} title={entry.label + " · " + number.format(entry.count)}>
              <div className="studio-bar-track">
                {type === "bar"
                  ? <div className="studio-bar" style={{ height: entry.count ? `max(3px, ${100 * entry.count / highest}%)` : 0 }} />
                  : <div className="studio-chart-point" style={{ top: `${positions[index].y}%` }} />}
              </div>
              <span className="studio-chart-date">{showDate ? entry.label : ""}</span>
            </li>;
          })}
        </ol>
        {polygon && <div className="studio-chart-line" aria-hidden="true" style={{ clipPath: `polygon(${polygon})` }} />}
      </div>
    </div>}
    <details className="studio-chart-data">
      <summary>View daily data</summary>
      <div className="studio-chart-data-scroll" role="region" aria-label={metric + " daily data"} tabIndex={0}>
        <table>
          <caption className="sr-only">{metric} by day (UTC)</caption>
          <thead><tr><th scope="col">Day (UTC)</th><th scope="col">{metric}</th></tr></thead>
          <tbody>{entries.map((entry) => <tr key={entry.date}>
            <td><time dateTime={entry.date}>{entry.label}</time></td><td>{number.format(entry.count)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </div>;
}
