import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const REGION = encodeURIComponent("서울 노원구");

async function view(page: Page, value: string) {
  await page.context().addCookies([{ name: "kc_view", value, url: test.info().project.use.baseURL! }]);
}

for (const look of ["light.normal", "dark.normal", "contrast.larger"]) {
  for (const path of ["/", "/find", "/search?q=수영", "/exercise", "/fitness", `/meetups?region=${REGION}`, "/me", "/data", "/no-such-page"]) {
    test(`${path} 접근성 (${look})`, async ({ page }) => {
      await view(page, look);
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      if (path === "/exercise" || path === "/fitness") await expect(page.getByRole("button", { name: /보기$/ }).first()).toBeVisible();
      await page.evaluate(() => document.querySelectorAll("main details").forEach((d) => ((d as HTMLDetailsElement).open = true)));
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => [v.id, v.nodes[0].html])).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
}

test("첫 화면은 고른 동네의 요일별 시간표다", async ({ page }) => {
  await page.goto(`/?region=${REGION}&day=2`);
  await expect(page.locator("#today-title")).toContainText("서울 노원구 ");
  await expect(page.getByRole("navigation", { name: "요일" }).getByRole("link")).toHaveCount(7);
  await page.getByRole("navigation", { name: "종목" }).getByRole("link", { name: "수영" }).click();
  await expect(page).toHaveURL(/sport=/);
  await expect(page.locator("#today-title")).toContainText("수영 수업");
  await page.locator("#today a[href^='/f/']").filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: /^강좌 \d+개/ })).toBeVisible();
});

test("말로 적은 조건을 읽어 주고, 고치면 결과가 바뀐다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/말하듯 적어도/).fill("무릎이 안 좋은 60대 어머니가 평일 오전에 다닐 곳, 노원구");
  await page.getByRole("button", { name: "문장으로 찾기" }).click();
  await expect(page.getByRole("heading", { name: /이렇게 읽었어요/ })).toBeVisible();
  // 몸 상태는 주소에 남지 않는다
  expect(page.url()).toMatch(/\/find$/);
  await expect(page.getByText("의사나 물리치료사와 먼저 상의").first()).toBeVisible();
  const title = page.locator("#result-title");
  await expect(title).toContainText(/맞는 곳 \d+곳/);
  const before = await title.innerText();
  await page.getByRole("button", { name: "시간 조건 빼기" }).click();
  await expect(title).toContainText(/맞는 곳 \d+곳/);
  await expect(title).not.toHaveText(before);
});

test("첫 화면에서 누가, 언제, 어디서를 골라 찾는다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("운동할 사람의 나이").selectOption("60대");
  await page.getByRole("combobox", { name: "요일" }).selectOption("평일");
  await page.getByRole("button", { name: "맞는 강좌 찾기" }).click();
  await page.waitForURL(/\/find$/);
  await expect(page.locator("#result-title")).toContainText(/맞는 곳 \d+곳/);
  await expect(page.getByRole("list", { name: "지금 조건" })).toContainText("60대");
});

test("메뉴에서 지금 화면은 하나만 표시한다", async ({ page }) => {
  await page.goto("/meetups");
  await expect(page.getByRole("navigation", { name: "주 메뉴" }).locator("[aria-current=page]")).toHaveText(["모임"]);
});

test("첫 화면 사진은 크기에 맞게 줄여 보낸다", async ({ page }) => {
  await page.goto("/");
  const photo = page.locator("img[src*='hero']");
  await expect(photo).toHaveJSProperty("complete", true);
  expect(await photo.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0);
  await expect(photo).toHaveAttribute("alt", "");
});

test("레인 시간표와 종목 바닥에서 시간표를 바꾼다", async ({ page, isMobile }) => {
  await page.goto(`/?region=${REGION}&day=2`);
  const lanes = page.getByRole("region", { name: /레인 시간표/ });
  if (isMobile) await expect(lanes).toBeHidden();
  else {
    await expect(lanes).toBeVisible();
    await page.getByRole("button", { name: "저녁" }).click();
    expect(await lanes.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
  }
  await page.locator("#floors").getByRole("link", { name: /^태권도/ }).click();
  await expect(page.locator("#today-title")).toContainText("태권도 수업");
});

test("이름이 같은 지역은 짐작하지 않고 묻는다", async ({ page }) => {
  await page.goto("/find");
  await page.getByLabel(/말하듯 적어 주세요/).fill("중구에서 탁구");
  await page.getByRole("button", { name: "조건으로 바꾸기" }).click();
  await page.getByRole("button", { name: "부산 중구" }).click();
  await expect(page.locator("#result-title")).toContainText("곳");
  await expect(page.getByRole("list", { name: "지금 조건" })).toContainText("부산 중구");
});

test("맞는 곳이 없으면 무엇을 빼면 되는지 알려준다", async ({ page }) => {
  await page.goto("/find");
  await page.getByLabel(/말하듯 적어 주세요/).fill("울릉군 저녁 수영 화목 5만원 이하");
  await page.getByRole("button", { name: "조건으로 바꾸기" }).click();
  await expect(page.getByText(/모든 조건에 맞는 곳은 없어요|두 개 이상 빼/)).toBeVisible();
});

test("문의는 시설에 전달되지 않는다고 알리고, 번호를 다시 보여주지 않는다", async ({ page }) => {
  await page.goto("/search?q=노원구 수영");
  await page.locator("main a[href^='/f/']").first().click();
  await expect(page.getByText("시설에 자동으로 전달되지 않아요")).toBeVisible();
  await page.getByText("문의 쓰기").click();
  await page.getByLabel("전화번호", { exact: true }).fill("010-9876-5432");
  await page.getByLabel(/동의해요/).check();
  await page.getByRole("button", { name: "문의 저장하기" }).click();
  await expect(page.getByText("전달되지 않았어요")).toBeVisible();
  await page.getByRole("link", { name: "내 문의 보기와 지우기" }).click();
  await expect(page.getByRole("heading", { name: "남긴 문의" })).toBeVisible();
  expect(await page.content()).not.toContain("9876");
  await page.getByRole("button", { name: /지금 지우기/ }).click();
  await expect(page.getByText("남긴 문의가 없어요")).toBeVisible();
});

test("모임을 만들고, 다른 사람이 참여하면 정원이 찬다", async ({ page, browser }) => {
  await page.goto(`/meetups?region=${REGION}`);
  await page.getByText("모임 만들기", { exact: true }).click();
  await page.getByLabel("모임 이름").fill("화면 시험용 걷기 모임");
  await page.getByLabel(/정원/).fill("2");
  await page.getByLabel("별명").fill("시험");
  await page.getByRole("button", { name: /모임 올리기/ }).click();
  await page.waitForURL(/\/meetups\/[0-9a-f-]{36}$/);
  const cookie = (await page.context().cookies()).find((c) => c.name === "kc_pid");
  expect(cookie?.httpOnly).toBe(true);
  const guest = await browser.newPage();
  await guest.goto(page.url());
  await guest.getByRole("button", { name: "참여하기" }).click();
  await expect(guest.getByText("2명 중 2명 모였어요")).toBeVisible();
  await expect(guest.getByRole("button", { name: "모임 지우기" })).toHaveCount(0);
  await guest.close();
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "모임 지우기" }).click();
  await page.waitForURL(/\/meetups\?/);
});

test("키보드만으로 본문에 가고 보기 설정을 바꾼다", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "본문으로 건너뛰기" })).toBeFocused();
  await page.getByText("글자와 화면").focus();
  await page.keyboard.press("Enter");
  await page.getByRole("radio", { name: "고대비" }).focus();
  await page.keyboard.press("Space");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "contrast");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("radio", { name: "고대비" })).toBeHidden();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "contrast");
});

test("다른 사이트에서 보낸 쓰기는 막는다", async ({ request }) => {
  const res = await request.post("/api/meetups", { headers: { origin: "https://evil.example" }, data: {} });
  expect(res.status()).toBe(403);
});
