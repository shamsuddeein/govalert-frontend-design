import { describe, expect, it } from "vitest";
import { escapeTelegramMarkdown } from "./telegramMarkdown";

describe("escapeTelegramMarkdown", () => {
  it("escapes legacy Markdown metacharacters and backslashes", () => {
    expect(escapeTelegramMarkdown("A_B *C* `D` [E](https://x.example)")).toBe(
      "A\\_B \\*C\\* \\`D\\` \\[E](https://x.example)",
    );
    expect(escapeTelegramMarkdown("path\\to\\*file")).toBe("path\\\\to\\\\\\*file");
  });
  it("handles null/undefined/numbers", () => {
    expect(escapeTelegramMarkdown(null)).toBe("");
    expect(escapeTelegramMarkdown(undefined)).toBe("");
    expect(escapeTelegramMarkdown(95)).toBe("95");
  });
});
