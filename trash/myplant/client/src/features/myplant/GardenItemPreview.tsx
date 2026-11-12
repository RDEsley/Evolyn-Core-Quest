import { memo } from "react";
import type { GardenCatalogItem } from "@shared/myplant-catalog";

/** Original vectors: collection previews never allocate WebGL contexts. */
export const GardenItemPreview = memo(function GardenItemPreview({
  item,
  size,
}: {
  item: GardenCatalogItem;
  size?: number;
}) {
  const [dark = "#286e4d", main = "#3d9561", light = "#a2d98d"] = item.colors;
  return (
    <svg
      className="garden-item-preview"
      width="100%"
      height="132"
      style={{ display: 'block', maxWidth: '100%', ...(size ? { width: size, height: size } : {}) }}
      viewBox="0 0 160 132"
      role="img"
      aria-label={item.name}
    >
      <ellipse
        cx="80"
        cy="112"
        rx="57"
        ry="14"
        fill={item.category === "ground" ? main : "#aacba0"}
      />
      {item.category === "theme" ? (
        <>
          <circle cx="80" cy="61" r="45" fill={dark} />
          <path d="M55 87 Q80 58 110 85" fill={main} />
          <circle cx="100" cy="39" r="13" fill={light} />
          {item.id.includes("halloween") ? (
            <>
              <ellipse cx="64" cy="72" rx="17" ry="15" fill="#ec9945" />
              <path
                d="m53 70 6-5 4 7m3-7 6 5-9 2m-7 7h13"
                stroke="#55356c"
                fill="none"
                strokeWidth="3"
              />
            </>
          ) : null}
        </>
      ) : item.category === "ground" ? (
        <>
          <path d="m26 89 53-25 53 25-53 25z" fill={light} />
          <path d="m26 89 53 25v10l-53-25zm53 25 53-25v10l-53 25" fill={dark} />
        </>
      ) : item.category === "leaves" ? (
        <>
          <path d="M80 102C29 87 35 38 106 25c19 38 14 69-26 77" fill={main} />
          <path
            d="m68 107 33-64"
            stroke={dark}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="m80 83-17-24m23 10 20-5" stroke={light} strokeWidth="3" />
        </>
      ) : (
        <>
          <path
            d={
              item.id === "midnight_01"
                ? "M75 111l7-30-6-20 8-16 6 4-7 15 6 20-7 27z"
                : "M72 111l5-59h7l7 59z"
            }
            fill={item.category === "tree" ? main : "#886046"}
          />
          <path
            d="m80 83-25-21m27 12 27-17"
            stroke={item.category === "tree" ? dark : "#74513b"}
            strokeWidth="6"
            strokeLinecap="round"
          />
          {item.id === "glacial_pine_01" ? (
            <>
              <path
                d="m80 21-25 37h50zm0 23-36 41h72zm0 21-43 36h86z"
                fill={main}
              />
              <path
                d="m80 21 25 37H80zm0 23 36 41H80zm0 21 43 36H80z"
                fill={light}
                opacity=".65"
              />
            </>
          ) : (
            <>
              <ellipse
                cx="56"
                cy="56"
                rx={item.id === "oak_01" ? 31 : 24}
                ry="24"
                fill={dark}
              />
              <ellipse cx="103" cy="55" rx="25" ry="25" fill={main} />
              <ellipse cx="80" cy="38" rx="30" ry="25" fill={main} />
              <ellipse
                cx="75"
                cy="31"
                rx="18"
                ry="13"
                fill={light}
                opacity=".65"
              />
              {item.id === "cherry_01" || item.id === "jacaranda_01"
                ? [52, 70, 95, 111].map((x, i) => (
                    <circle
                      key={x}
                      cx={x}
                      cy={45 + (i % 2) * 14}
                      r="4"
                      fill={light}
                    />
                  ))
                : null}
            </>
          )}
        </>
      )}
    </svg>
  );
});
