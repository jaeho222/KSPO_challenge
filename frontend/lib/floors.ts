import type { SPORTS } from "./conditions.ts";

type Sport = (typeof SPORTS)[number];
export type Floor = {
  /** 바닥색과 그 위의 글자색. 대비 4.5:1 이상인지 tests/floors.test.ts가 확인한다 */
  bg: string;
  on: string;
  /** 위에서 본 사진이 있는 종목만. 없으면 art로 그린다 */
  photo?: string;
  /** 사진을 길게 자를 때 남길 자리. 사람이 잘리지 않게 한다 */
  focus?: string;
  /** 120×90 바닥에 긋는 코트 선 */
  art: string;
  /** 노랑이나 청록으로 겹쳐 긋는 선 */
  extra?: string;
};

const INK = "#15171a";
const WHITE = "#ffffff";
const MAT = "#1f3a68";
const LILAC = "#c9bce0";
const PLUM = "#6e2a4c";
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;
const pins = [[90, 45], [98, 40], [98, 50], [106, 35], [106, 45], [106, 55]].map(([x, y]) => circle(x, y, 2.4)).join("");

export const FLOORS: Record<Sport, Floor> = {
  수영: { bg: "#0b6b80", on: WHITE, photo: "swim", focus: "50% 85%", art: "M0 9H120M0 27H120M0 45H120M0 63H120M0 81H120" },
  태권도: { bg: MAT, on: WHITE, photo: "taekwondo", focus: "50% 38%", art: "M36 6H84L108 28V62L84 84H36L12 62V28ZM54 34V56M66 34V56" },
  "댄스(줌바 등)": { bg: LILAC, on: INK, photo: "dance", focus: "50% 8%", art: `${box(8, 8, 104, 74)}M8 45H112M60 8V82` },
  "축구(풋살)": { bg: "#3f6420", on: WHITE, photo: "soccer", art: `${box(6, 6, 108, 78)}M60 6V84${circle(60, 45, 14)}M6 24H26V66H6M114 24H94V66H114` },
  농구: { bg: "#dda14b", on: INK, photo: "basketball", focus: "80% 30%", art: `${box(6, 6, 108, 78)}M60 6V84${circle(60, 45, 10)}M6 32H34V58H6M114 32H86V58H114M6 12H18A34 34 0 0 1 18 78H6M114 12H102A34 34 0 0 0 102 78H114` },
  테니스: { bg: "#1f5c99", on: WHITE, photo: "tennis", focus: "40% 20%", art: `${box(8, 10, 104, 70)}M8 20H112M8 70H112M60 4V86M34 20V70M86 20V70M34 45H86` },
  배드민턴: { bg: "#12664a", on: WHITE, photo: "badminton", art: `${box(8, 10, 104, 70)}M8 17H112M8 73H112M60 4V86M44 10V80M76 10V80M8 45H44M76 45H112` },
  요가: { bg: PLUM, on: WHITE, photo: "yoga", focus: "50% 14%", art: `${box(14, 12, 24, 66)}${box(48, 12, 24, 66)}${box(82, 12, 24, 66)}` },
  필라테스: { bg: PLUM, on: WHITE, art: `${box(10, 28, 100, 34)}M34 28V62${circle(74, 45, 11)}M10 36H4V54H10` },
  헬스: { bg: "#2b2e32", on: WHITE, photo: "gym", focus: "50% 92%", art: "M10 45H110M24 24V66M34 30V60M96 24V66M86 30V60", extra: "M6 4V86" },
  탁구: { bg: "#7e1f24", on: WHITE, photo: "tabletennis", art: `${box(16, 18, 88, 54)}M16 45H104M60 12V78` },
  검도: { bg: MAT, on: WHITE, art: `${box(18, 6, 84, 78)}M56 41L64 49M64 41L56 49M44 38V52M76 38V52` },
  유도: { bg: MAT, on: WHITE, art: `${box(8, 4, 104, 82)}M48 36V54M72 36V54`, extra: box(24, 14, 72, 62) },
  주짓수: { bg: MAT, on: WHITE, art: "M0 30H120M0 60H120M30 0V90M60 0V90M90 0V90", extra: circle(60, 45, 26) },
  합기도: { bg: MAT, on: WHITE, art: `${box(8, 6, 104, 78)}${circle(60, 45, 28)}${circle(60, 45, 4)}` },
  복싱: { bg: "#234e8f", on: WHITE, art: `${box(24, 9, 72, 72)}${box(28, 13, 64, 64)}${box(32, 17, 56, 56)}M24 9L32 17M96 9L88 17M24 81L32 73M96 81L88 73` },
  "무용(발레 등)": { bg: LILAC, on: INK, art: "M6 14H114M6 20H114M20 82A40 40 0 0 1 100 82M36 82A24 24 0 0 1 84 82M60 82V42" },
  에어로빅: { bg: LILAC, on: INK, art: `${box(12, 14, 40, 18)}${box(68, 14, 40, 18)}${box(40, 40, 40, 18)}${box(12, 66, 40, 18)}${box(68, 66, 40, 18)}` },
  줄넘기: { bg: "#a92a1a", on: WHITE, art: "M22 45C22 0 98 0 98 45M22 45V60M98 45V60M22 45C22 98 98 98 98 45M52 45H68" },
  골프: { bg: "#2f6b3c", on: WHITE, art: `M14 58C10 22 50 4 82 14S118 62 86 76S18 90 14 58Z${circle(76, 40, 3)}M76 40V12L92 18L76 24` },
  클라이밍: { bg: "#55606b", on: WHITE, art: "M14 70L26 62L30 74ZM36 44L50 40L48 54L38 54ZM62 60L74 56L76 68L64 70ZM58 22L72 16L74 30ZM88 38L104 34L102 48L90 48ZM22 20L34 16L32 28ZM94 12L104 14L98 22Z" },
  롤러인라인: { bg: "#3c4a5c", on: WHITE, art: "M36 10H84A35 35 0 0 1 84 80H36A35 35 0 0 1 36 10ZM40 26H80A19 19 0 0 1 80 64H40A19 19 0 0 1 40 26Z", extra: "M60 10V26" },
  야구: { bg: "#8a4b22", on: WHITE, art: `M60 78L26 44L60 10L94 44Z${circle(60, 45, 5)}M60 78L8 26M60 78L112 26M55 74H65V80L60 84L55 80Z` },
  볼링: { bg: "#dda14b", on: INK, art: `M0 26H120M0 64H120${pins}M40 45L34 42V48ZM46 37L40 34V40ZM46 53L40 50V56ZM16 26V64` },
  승마: { bg: "#d2b382", on: INK, art: `${box(6, 14, 108, 62)}${circle(33, 45, 25)}${circle(87, 45, 25)}M60 8V14M60 76V82` },
  "빙상(스케이트)": { bg: "#d5e6ee", on: INK, art: `M26 8H94A20 20 0 0 1 114 28V62A20 20 0 0 1 94 82H26A20 20 0 0 1 6 62V28A20 20 0 0 1 26 8ZM60 8V82${circle(60, 45, 11)}M42 8V82M78 8V82` },
  크로스핏: { bg: "#2b2e32", on: WHITE, art: `${circle(60, 45, 34)}${circle(60, 45, 22)}${circle(60, 45, 5)}`, extra: "M0 45H26M94 45H120" },
  당구: { bg: "#1c6652", on: WHITE, art: `${box(8, 14, 104, 62)}${circle(8, 14, 4)}${circle(112, 14, 4)}${circle(8, 76, 4)}${circle(112, 76, 4)}${circle(38, 52, 4)}${circle(78, 34, 4)}${circle(88, 58, 4)}M42 50L74 36` },
  펜싱: { bg: "#4a4f57", on: WHITE, art: `${box(2, 32, 116, 26)}M60 32V58M44 32V58M76 32V58M20 32V58M100 32V58` },
  스쿼시: { bg: "#dda14b", on: INK, art: `${box(14, 6, 92, 78)}M58 6V84M58 45H106M58 6V28H80V6M58 84V62H80V84` },
  배구: { bg: "#c4551a", on: WHITE, art: `${box(8, 14, 104, 62)}M60 6V84M42 14V76M78 14V76` },
  종합체육시설: { bg: "#c8321f", on: WHITE, art: `${box(6, 6, 108, 78)}M60 6V84${circle(60, 45, 12)}M6 30H30V60H6M114 30H90V60H114`, extra: box(24, 18, 72, 54) },
  기타종목: { bg: "#4b5560", on: WHITE, art: `${circle(60, 45, 20)}M60 0V25M60 65V90` },
};

export const floorOf = (sport: string): Floor => FLOORS[sport as Sport] ?? FLOORS["기타종목"];
export const shortSport = (sport: string) => sport.replace(/\(.*\)/, "");
