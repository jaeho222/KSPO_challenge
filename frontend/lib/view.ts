export const SIZES = { normal: "보통", large: "크게", larger: "아주 크게" };
export const THEMES = { auto: "기기 설정", light: "밝게", dark: "어둡게", contrast: "고대비" };
export type View = { size: keyof typeof SIZES; theme: keyof typeof THEMES };

/** 쿠키에 적힌 보기 설정. 서버에서 읽어 첫 화면부터 맞는 크기와 색으로 그린다. */
export function readView(cookie: string | undefined): View {
  const [theme, size] = (cookie ?? "").split(".");
  return {
    theme: theme in THEMES ? (theme as View["theme"]) : "auto",
    size: size in SIZES ? (size as View["size"]) : "normal",
  };
}
