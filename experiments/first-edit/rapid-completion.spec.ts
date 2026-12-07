import { expect, test, type Page } from "@playwright/test";

async function openTextEditor(page: Page) {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.locator(".dvn-scroller").click({ position: { x: 100, y: 50 } });
    await expect(page.getByTestId("data-grid-canvas")).toBeFocused();
    await page.keyboard.press("j");
    const editor = page.locator("textarea:focus");
    await expect(editor).toHaveValue("j");
    return editor;
}

async function expectCompletion(page: Page, value: string, movement: [number, number]) {
    await expect(page.locator(".gdg-clip-region")).toHaveCount(0);
    const { edits, finishes, selections, cells } = await page.evaluate(() => {
        const results = window.results as typeof window.results & {
            edits: unknown[];
            finishes: unknown[];
            selections: { cell: [number, number] | null }[];
            cells: Record<string, string>;
        };
        return {
            edits: results.edits,
            finishes: results.finishes,
            selections: results.selections,
            cells: results.cells,
        };
    });
    expect(finishes).toEqual([{ cell: expect.objectContaining({ data: value }), movement, time: expect.any(Number) }]);
    expect(edits).toEqual([
        { location: [0, 0], cell: expect.objectContaining({ data: value }), time: expect.any(Number) },
    ]);
    expect(cells).toEqual({ "0,0": value });
    const moves = selections
        .map(({ cell }) => cell)
        .filter((cell, index, all) => index === 0 || cell?.join(",") !== all[index - 1]?.join(","));
    expect(moves).toEqual([[0, 0], movement]);
}

test.afterEach(async ({ page }, testInfo) => {
    const results = await page.evaluate(() => window.results);
    await testInfo.attach("rapid-completion-results", {
        body: JSON.stringify(results, null, 2),
        contentType: "application/json",
    });
});

for (const [key, movement] of [
    ["Enter", [0, 1]],
    ["Tab", [1, 0]],
] as const) {
    for (const delay of [0, 25, 75]) {
        test(`native rapid ${key} at ${delay}ms per character`, async ({ page }) => {
            await openTextEditor(page);
            await page.keyboard.type("klm", { delay });
            await page.keyboard.press(key);
            await expectCompletion(page, "jklm", [...movement]);
        });
    }
}

test("native Shift+Enter inserts a newline and keeps the edit open", async ({ page }) => {
    const editor = await openTextEditor(page);
    await page.keyboard.type("ust the first line");
    await expect(editor).toHaveValue("just the first line");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("second line");

    const value = "just the first line\nsecond line";
    await expect(editor).toHaveValue(value);
    await expect(editor).toBeFocused();
    expect(
        await page.evaluate(() => {
            const results = window.results as typeof window.results & { edits: unknown[]; finishes: unknown[] };
            return { edits: results.edits, finishes: results.finishes };
        })
    ).toEqual({ edits: [], finishes: [] });

    await page.keyboard.press("Enter");
    await expectCompletion(page, value, [0, 1]);
});

test("controlled timers preserve the edit when an ordinary key and Enter arrive in the same task", async ({ page }) => {
    const editor = await openTextEditor(page);
    await editor.evaluate(async input => {
        if (!(input instanceof HTMLTextAreaElement)) throw new Error("Expected a textarea");
        const browser: Window = window;
        const original = browser.setTimeout;
        const queued: (() => void)[] = [];
        browser.setTimeout = (handler, delay, ...args) => {
            if (delay === 0 && typeof handler === "function") {
                queued.push(() => handler(...args));
                return -queued.length;
            }
            return original.call(browser, handler, delay, ...args);
        };
        try {
            input.dispatchEvent(new KeyboardEvent("keydown", { key: "k", bubbles: true, cancelable: true }));
            const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
            setValue?.call(input, "jk");
            input.dispatchEvent(new InputEvent("input", { bubbles: true, data: "k", inputType: "insertText" }));
            await Promise.resolve();
            input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        } finally {
            browser.setTimeout = original;
        }
        if (queued.length === 0) throw new Error("Expected a queued Enter completion");
        for (const callback of queued) callback();
    });
    await expectCompletion(page, "jk", [0, 1]);
});

test("native editing survives custom editor replacement and retained callbacks", async ({ page }) => {
    await page.goto("/?lifecycle");
    await page.waitForLoadState("networkidle");
    await page.locator(".dvn-scroller").click({ position: { x: 100, y: 50 } });
    await expect(page.getByTestId("data-grid-canvas")).toBeFocused();
    await page.keyboard.press("a");

    const first = page.getByRole("textbox", { name: "First custom editor" });
    await expect(first).toBeFocused();
    await page.keyboard.type("bc");
    await page.getByRole("button", { name: "Replace editor" }).click();

    const replacement = page.getByRole("textbox", { name: "Replacement custom editor" });
    await expect(replacement).toBeFocused();
    await expect(replacement).toHaveValue("abc");
    await page.getByRole("button", { name: "Invoke previous completion" }).click();
    await page.getByRole("button", { name: "Invoke previous change" }).click();
    await expect(replacement).toHaveValue("abc");
    await expect(replacement).toHaveAttribute("aria-invalid", "false");
    expect(
        await page.evaluate(() => {
            const results = window.results as typeof window.results & { edits: unknown[]; finishes: unknown[] };
            return { edits: results.edits, finishes: results.finishes };
        })
    ).toEqual({ edits: [], finishes: [] });

    await replacement.click();
    await page.keyboard.press("End");
    await page.keyboard.type("def");
    // The custom editor consumes Tab and requests vertical movement instead.
    await page.keyboard.press("Tab");
    await expectCompletion(page, "abcdef", [0, 1]);
});
