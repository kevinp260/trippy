import { StatusBadge } from "../ui/status-badge";

export function TimelineGap({
  text,
  label,
}: {
  text: string;
  label: "free_time" | "tight" | "overlap";
}) {
  const tone = label === "tight" ? "warning" : label === "overlap" ? "danger" : "accent";
  return (
    <div className="timeline-gap">
      <StatusBadge tone={tone}>{text}</StatusBadge>
    </div>
  );
}
