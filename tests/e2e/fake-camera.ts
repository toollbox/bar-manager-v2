import { writeFileSync } from "node:fs";
import { chromium, type Browser } from "@playwright/test";

const LEFT =
  "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split(
    " ",
  );
const PARITY =
  "LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL".split(
    " ",
  );
const invert = (bits: string) =>
  [...bits].map((bit) => (bit === "1" ? "0" : "1")).join("");

/** The bars of an EAN-13 barcode, as 95 ones (black) and zeros (white). */
function ean13Bars(code: string) {
  const [first, ...digits] = [...code].map(Number);
  const left = digits
    .slice(0, 6)
    .map((digit, index) =>
      PARITY[first][index] === "L"
        ? LEFT[digit]
        : [...invert(LEFT[digit])].reverse().join(""),
    );
  const right = digits.slice(6).map((digit) => invert(LEFT[digit]));
  return `101${left.join("")}01010${right.join("")}101`;
}

/** A browser whose camera sees blank paper for a while, then a barcode. */
export async function browserSeeingBarcode(
  browser: Browser,
  code: string,
  file: string,
) {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  const bars = [...ean13Bars(code)]
    .map((bit, index) =>
      bit === "1"
        ? `<rect x="${130 + index * 4}" y="120" width="4" height="240"/>`
        : "",
    )
    .join("");
  const picture = async (content: string) => {
    await page.setContent(
      `<style>body{margin:0}</style><svg width="640" height="480"><rect width="640" height="480" fill="#fff"/>${content}</svg>`,
    );
    return page.screenshot({ type: "jpeg", quality: 95 });
  };
  const blank = await picture("");
  const printed = await picture(bars);
  await page.close();
  // An MJPEG clip is JPEG pictures one after another; Chromium loops it.
  writeFileSync(
    file,
    Buffer.concat([
      ...Array<Buffer>(90).fill(blank),
      ...Array<Buffer>(60).fill(printed),
    ]),
  );
  return chromium.launch({
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      `--use-file-for-fake-video-capture=${file}`,
    ],
  });
}
