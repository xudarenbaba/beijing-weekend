import { formatMinutes } from "../../lib/format";
import type { Attraction } from "../../types";

interface AttractionDetailProps {
  attraction: Attraction;
  suitability: string | null;
}

function stale(verifiedAt: string): boolean {
  const then = Date.parse(`${verifiedAt}T00:00:00+08:00`);
  if (Number.isNaN(then)) return false;
  return Date.now() - then > 30 * 24 * 60 * 60 * 1000;
}

export function AttractionDetail({ attraction, suitability }: AttractionDetailProps) {
  const old = stale(attraction.verifiedAt);
  return (
    <section className="detail">
      <h3>{attraction.name}</h3>
      {suitability ? <p className="suit">{suitability}</p> : null}
      <dl>
        <div>
          <dt>开放时间</dt>
          <dd>{attraction.hours}</dd>
        </div>
        <div>
          <dt>票价</dt>
          <dd>{attraction.ticket}</dd>
        </div>
        <div>
          <dt>推荐游玩</dt>
          <dd>大约 {formatMinutes(attraction.durationMin)}</dd>
        </div>
        <div>
          <dt>预约</dt>
          <dd>{attraction.reservation}</dd>
        </div>
        <div>
          <dt>出站</dt>
          <dd>{attraction.chip.walk}</dd>
        </div>
      </dl>
      <h4>攻略</h4>
      <p>{attraction.summary}</p>
      <p>{attraction.itinerary}</p>
      {attraction.accessNote ? <p>{attraction.accessNote}</p> : null}
      <p className="fine">
        核验于 {attraction.verifiedAt}。出发前以官网为准。{old ? "这条记录已超过 30 天，请再核对。" : ""}
        {attraction.source}
      </p>
    </section>
  );
}
