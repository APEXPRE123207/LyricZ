import { memo } from "react";
export const Decor = memo(function Decor({
  design,
  amount,
  cue,
}: {
  design: string;
  amount: number;
  cue: number;
}) {
  if (design === "visual")
    return (
      <svg
        className="scenery"
        viewBox="0 0 600 200"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${95 + i * 3} Q150 ${20 - amount + i * 5} 300 100 T600 ${95 + i * 2}`}
          />
        ))}
      </svg>
    );
  if (design === "fisheye-visual")
    return (
      <svg className="scenery" viewBox="0 0 600 200" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <ellipse
            key={i}
            cx="300"
            cy="100"
            rx={240 - i * 15}
            ry={95 - i * 8}
            transform={`rotate(${(i - 3) * 5 + (cue % 5)} 300 100)`}
          />
        ))}
      </svg>
    );
  return null;
});
