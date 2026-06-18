import { Route } from "lucide-react";

export function TravelConnector({
  text,
}: {
  text: string;
}) {
  return (
    <div className="travel-connector" aria-label={text}>
      <span className="travel-connector-pill">
        <Route size={14} strokeWidth={1.9} />
        <strong>{text}</strong>
      </span>
    </div>
  );
}
