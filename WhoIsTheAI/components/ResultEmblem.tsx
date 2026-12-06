import Svg, { Circle, G, Path, Rect } from "react-native-svg";

export type GameResult = "win" | "lose" | "unknown";

const circuitPins = [139, 151, 163, 175, 187];

export function ResultEmblem({ result }: { result: GameResult }) {
  const win = result === "win";
  const lose = result === "lose";
  const highlight = win ? "#f9d786" : lose ? "#ff9e91" : "#bddce6";
  const outline = win ? "#826744" : lose ? "#81545d" : "#4b6a7a";

  return (
    <Svg width="100%" height="100%" viewBox="0 0 326 184">
      <Path
        d="M15 79V50h28l24-24h32 M15 105v29h28l24 24h32 M311 79V50h-28l-24-24h-32 M311 105v29h-28l-24 24h-32 M0 92h84m158 0h84"
        fill="none"
        stroke={outline}
        strokeWidth={1}
        opacity={0.72}
      />
      <Path d="M7 92h28m256 0h28 M79 26h20m128 0h20 M79 158h20m128 0h20" fill="none" stroke={highlight} opacity={0.55} />
      <Circle cx={163} cy={92} r={80} fill="none" stroke={outline} strokeDasharray="1 5" />
      <Circle cx={163} cy={92} r={72} fill="none" stroke={outline} strokeWidth={1} />
      <Path d="M99 59a72 72 0 0 1 31-31m66 128a72 72 0 0 0 31-31 M163 5v15m0 144v15 M76 92h15m144 0h15"
        fill="none" stroke={highlight} strokeWidth={1.4} opacity={0.75} />
      <Path
        d="M140 37h46l32 32v46l-32 32h-46l-32-32V69Z"
        fill={win ? "#272219" : lose ? "#2d1d24" : "#182831"}
        stroke={highlight}
        strokeWidth={1.3}
      />
      <Path d="M143 43h40l29 29v40l-29 29h-40l-29-29V72Z" fill="none" stroke={outline} />

      {win ? (
        <G>
          <Path d="M143 71h-16v7c0 13 8 20 21 20m35-27h16v7c0 13-8 20-21 20"
            fill="none" stroke="#c58e53" strokeWidth={4} strokeLinejoin="round" />
          <Path d="M138 65h50v15c0 14-9 23-20 25v10h14v7h-38v-7h14v-10c-11-2-20-11-20-25Z"
            fill="#efbc64" stroke="#ffdf9b" strokeWidth={1.4} strokeLinejoin="round" />
          <Path d="M138 65h50v5h-50Zm30 40v10h14v7h-19V65h25v15c0 14-9 23-20 25Z" fill="#ce8c45" opacity={0.48} />
          <Path d="m163 74 4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1Z" fill="#fff1c8" />
          <Path d="M144 118h38 M142 71v9" fill="none" stroke="#fff1c8" strokeLinecap="round" />
        </G>
      ) : lose ? (
        <G>
          {circuitPins.map((pin) => (
            <Path key={pin} d={`M${pin} 53v8m0 62v8 M124 ${pin - 71}h8m62 0h8`}
              fill="none" stroke="#da796e" strokeWidth={1.6} />
          ))}
          <Rect x={132} y={61} width={62} height={62} rx={8} fill="#41252e" stroke="#f7a197" strokeWidth={2} />
          <Rect x={140} y={69} width={46} height={46} rx={5} fill="#261c25" stroke="#9c5a62" />
          <Path d="M145 92h9l4-11 7 23 6-12h10" fill="none" stroke="#ffc1ab" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={137} cy={66} r={1.5} fill="#ffd1b9" />
          <Circle cx={189} cy={118} r={1.5} fill="#ffd1b9" />
        </G>
      ) : (
        <Path d="M148 119V65m0 3c11-9 21 7 34 0v27c-13 7-23-9-34 0" fill="none" stroke={highlight} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </Svg>
  );
}
