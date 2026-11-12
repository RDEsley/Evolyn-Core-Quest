import {
  GARDEN_ITEM_BY_ID,
  GARDEN_RARITY_LABELS,
  type GardenBonusReward,
} from "@shared/myplant-catalog";
import { GardenItemPreview } from "./GardenItemPreview";

export function GardenBonusRewards({
  rewards,
}: {
  rewards: GardenBonusReward[] | undefined;
}) {
  if (!rewards?.length) return null;
  return (
    <section
      className="garden-bonus-rewards"
      aria-label="Bônus de coleção"
      style={{ display: "grid", gap: 8, marginTop: 12 }}
    >
      <strong>Bônus do jardim</strong>
      {rewards.map((reward, index) => (
        <div
          key={`${reward.item_id ?? reward.type}:${index}`}
          style={{ display: "flex", alignItems: "center", gap: 10 }}
        >
          {reward.item_id && GARDEN_ITEM_BY_ID[reward.item_id] ? (
            <div style={{ width: 72, flexShrink: 0 }}>
              <GardenItemPreview item={GARDEN_ITEM_BY_ID[reward.item_id]} size={60} />
            </div>
          ) : null}
          <span>
            <b>
              {reward.type === "leaves"
                ? `+${reward.amount} Folhas`
                : reward.label}
            </b>
            <small style={{ display: "block" }}>
              {reward.compensated
                ? "Item repetido · compensação recebida"
                : reward.rarity
                  ? `${GARDEN_RARITY_LABELS[reward.rarity]} · adicionada à coleção`
                  : "Recebido"}
            </small>
          </span>
        </div>
      ))}
    </section>
  );
}
