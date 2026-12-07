import * as React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getDefaultTheme, GridCellKind, type GridCell, type Item, type ProvideEditorCallback } from "../src/index.js";
import type { ProvideEditorComponent } from "../src/internal/data-grid/data-grid-types.js";
import DataGridOverlayEditor from "../src/internal/data-grid-overlay-editor/data-grid-overlay-editor.js";

const content = { kind: GridCellKind.Text, data: "original", displayData: "original", allowOverlay: true } as const;
const edited = { ...content, data: "edited" };
const firstCell: Item = [0, 0];
const target = { x: 0, y: 0, width: 100, height: 30 };
type EditorProps = React.ComponentProps<ProvideEditorComponent<GridCell>>;
type Complete = EditorProps["onFinishedEditing"];

function setup(onFinish = vi.fn()) {
    let retained: Complete | undefined;
    const Editor: ProvideEditorComponent<GridCell> = ({ value, onFinishedEditing }) => {
        React.useLayoutEffect(() => {
            retained = onFinishedEditing;
        }, [onFinishedEditing]);
        return <input aria-label="editor" value={value.kind === GridCellKind.Text ? value.data : ""} readOnly />;
    };
    const provideEditor: ProvideEditorCallback<GridCell> = () => ({ editor: Editor });
    function overlay(
        cell: Item = firstCell,
        overrides: Partial<React.ComponentProps<typeof DataGridOverlayEditor>> = {}
    ) {
        return (
            <DataGridOverlayEditor
                key={cell.join(",")}
                id="test-overlay"
                target={target}
                cell={cell}
                content={content}
                forceEditMode={true}
                highlight={false}
                theme={getDefaultTheme()}
                getCellRenderer={() => undefined}
                provideEditor={provideEditor}
                activation={{ inputType: "keyboard", key: "Enter" }}
                onFinishEditing={(value, movement) => onFinish(cell, value, movement)}
                {...overrides}
            />
        );
    }
    return {
        overlay,
        onFinish,
        retained() {
            if (retained === undefined) throw new Error("Editor has not mounted");
            return retained;
        },
    };
}

function pressEnter() {
    fireEvent.keyDown(screen.getByRole("textbox", { name: "editor" }), { key: "Enter" });
}

function flush() {
    act(() => vi.runAllTimers());
}

describe("overlay completion", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        const portal = document.createElement("div");
        portal.id = "portal";
        document.body.append(portal);
    });

    afterEach(() => {
        cleanup();
        document.getElementById("portal")?.remove();
        vi.useRealTimers();
    });

    test("custom completion called twice delivers the first value and movement once", () => {
        const editor = setup();
        render(editor.overlay());
        const complete = editor.retained();
        act(() => {
            complete(edited, [1, 0]);
            complete(content, [0, 1]);
        });
        expect(editor.onFinish.mock.calls).toEqual([[firstCell, edited, [1, 0]]]);
    });

    test.each([true, false])("custom and outside completion compete (custom first=%s)", customFirst => {
        const editor = setup();
        render(editor.overlay());
        const complete = editor.retained();
        const custom = () => act(() => complete(edited, [1, 0]));
        const outside = () => fireEvent.pointerDown(document.body);
        if (customFirst) {
            custom();
            outside();
        } else {
            outside();
            custom();
        }
        expect(editor.onFinish.mock.calls).toEqual([
            customFirst ? [firstCell, edited, [1, 0]] : [firstCell, content, [0, 0]],
        ]);
    });

    test("custom completion with explicit movement wins over a queued keyboard fallback", () => {
        const editor = setup();
        render(editor.overlay());
        pressEnter();
        act(() => editor.retained()(edited, [-1, 0]));
        flush();
        expect(editor.onFinish.mock.calls).toEqual([[firstCell, edited, [-1, 0]]]);
    });

    test.each(["custom", "keyboard", "outside"])("consumer cannot reenter %s completion", source => {
        const onFinish = vi.fn();
        const editor = setup(onFinish);
        render(editor.overlay());
        const complete = editor.retained();
        onFinish.mockImplementationOnce(() => complete(edited, [-1, 0]));
        if (source === "custom") act(() => complete(content, [1, 0]));
        if (source === "keyboard") pressEnter();
        if (source === "outside") fireEvent.pointerDown(document.body);
        flush();
        const movement = source === "custom" ? [1, 0] : source === "keyboard" ? [0, 1] : [0, 0];
        expect(onFinish.mock.calls).toEqual([[firstCell, content, movement]]);
    });
    test.each(["keyboard", "custom"])("ignores stale %s completion after unmount", source => {
        const editor = setup();
        const { unmount } = render(editor.overlay());
        const complete = editor.retained();
        if (source === "keyboard") pressEnter();
        unmount();
        if (source === "custom") act(() => complete(edited, [1, 0]));
        flush();
        expect(editor.onFinish.mock.calls).toEqual([]);
    });

    test("a replaced editing session cannot finish or interfere with the next cell", () => {
        const editor = setup();
        const secondCell: Item = [1, 0];
        const { rerender } = render(editor.overlay());
        const completeFirst = editor.retained();
        pressEnter();
        rerender(editor.overlay(secondCell));
        act(() => completeFirst(edited, [-1, 0]));
        flush();
        expect(editor.onFinish.mock.calls).toEqual([]);

        act(() => editor.retained()(edited, [0, 1]));
        expect(editor.onFinish.mock.calls).toEqual([[secondCell, edited, [0, 1]]]);
    });

    test("replacing a custom editor type invalidates its timer and retained callback in the same overlay", () => {
        const first = setup();
        const Replacement: ProvideEditorComponent<GridCell> = () => <input aria-label="replacement" readOnly />;
        const { rerender } = render(first.overlay());
        const completeFirst = first.retained();
        pressEnter();
        rerender(first.overlay(firstCell, { provideEditor: () => Replacement }));
        act(() => completeFirst(edited, [-1, 0]));
        flush();
        expect(first.onFinish.mock.calls).toEqual([]);

        fireEvent.keyDown(screen.getByRole("textbox", { name: "replacement" }), { key: "Tab" });
        flush();
        expect(first.onFinish.mock.calls).toEqual([[firstCell, content, [1, 0]]]);
    });

    test("accepts completion from the custom editor during StrictMode layout replay", () => {
        const editor = setup();
        let setups = 0;
        const ReplayEditor: ProvideEditorComponent<GridCell> = ({ onFinishedEditing }) => {
            React.useLayoutEffect(() => {
                setups++;
                if (setups === 2) {
                    onFinishedEditing(edited, [-1, 0]);
                    onFinishedEditing(content, [0, 1]);
                }
            }, [onFinishedEditing]);
            return null;
        };
        render(<React.StrictMode>{editor.overlay(firstCell, { provideEditor: () => ReplayEditor })}</React.StrictMode>);
        expect(setups).toBe(2);
        expect(editor.onFinish.mock.calls).toEqual([[firstCell, edited, [-1, 0]]]);
    });

    test("A → B → A gives the returning editor a fresh completion lifetime", () => {
        const a = setup();
        const EditorB: ProvideEditorComponent<GridCell> = () => null;
        function strictOverlay(overrides?: React.ComponentProps<typeof DataGridOverlayEditor>["provideEditor"]) {
            return (
                <React.StrictMode>
                    {a.overlay(firstCell, overrides === undefined ? {} : { provideEditor: overrides })}
                </React.StrictMode>
            );
        }
        const { rerender } = render(strictOverlay());
        const firstA = a.retained();
        pressEnter();
        rerender(strictOverlay(() => EditorB));
        rerender(strictOverlay());

        act(() => firstA(content, [1, 0]));
        flush();
        expect(a.onFinish.mock.calls).toEqual([]);
        act(() => a.retained()(edited));
        expect(a.onFinish.mock.calls).toEqual([[firstCell, edited, [0, 0]]]);
    });

    test("replacing the rendered editor does not reopen a finished session", () => {
        const editor = setup();
        const next = setup(editor.onFinish);
        const { rerender } = render(editor.overlay());
        act(() => editor.retained()(edited, [1, 0]));
        rerender(next.overlay());
        act(() => next.retained()(content, [0, 1]));
        expect(editor.onFinish.mock.calls).toEqual([[firstCell, edited, [1, 0]]]);
    });

    test("portal replacement rejects the previous completion and retains the normalized draft", () => {
        const editor = setup();
        const previousPortal = document.getElementById("portal");
        if (previousPortal === null) throw new Error("Test portal is missing");
        const nextPortal = document.createElement("div");
        document.body.append(nextPortal);
        const portalRef = { current: previousPortal };
        let complete: (() => void) | undefined;
        const DraftEditor: ProvideEditorComponent<GridCell> = ({ value, onChange, onFinishedEditing }) => {
            React.useLayoutEffect(() => {
                complete = () => onFinishedEditing(value, [1, 0]);
            }, [value, onFinishedEditing]);
            return (
                <>
                    <input
                        aria-label="draft"
                        value={value.kind === GridCellKind.Text ? value.data : ""}
                        onChange={() => onChange(edited)}
                    />
                    <button onClick={() => onFinishedEditing(value)}>Finish draft</button>
                </>
            );
        };
        const normalized = { ...edited, data: "EDITED" };
        const props = {
            portalElementRef: portalRef,
            provideEditor: () => DraftEditor,
            validateCell: (_: Item, value: GridCell) => (value === edited ? normalized : true),
        };
        try {
            const { rerender } = render(editor.overlay(firstCell, props));
            fireEvent.change(screen.getByRole("textbox", { name: "draft" }), { target: { value: "edited" } });
            const previous = screen.getByRole("textbox", { name: "draft" });
            expect(previous).toHaveProperty("value", normalized.data);
            fireEvent.keyDown(previous, { key: "Enter" });
            const previousCompletion = complete;
            if (previousCompletion === undefined) throw new Error("Draft editor has not mounted");

            portalRef.current = nextPortal;
            rerender(editor.overlay(firstCell, props));
            const next = screen.getByRole("textbox", { name: "draft" });
            expect(nextPortal.contains(next)).toBe(true);
            expect(next).toHaveProperty("value", normalized.data);
            act(previousCompletion);
            flush();
            expect(editor.onFinish.mock.calls).toEqual([]);
            fireEvent.click(screen.getByRole("button", { name: "Finish draft" }));
            expect(editor.onFinish.mock.calls).toEqual([[firstCell, normalized, [0, 0]]]);
        } finally {
            nextPortal.remove();
        }
    });

    test.each(["editor type", "portal"])("ignores a delayed change after replacing the %s", async replacement => {
        const editor = setup();
        const portal = document.getElementById("portal");
        if (portal === null) throw new Error("Test portal is missing");
        const nextPortal = document.createElement("div");
        document.body.append(nextPortal);
        const portalElementRef = { current: portal };
        const rejected = { ...content, data: "stale" };
        const normalized = { ...edited, data: "EDITED" };
        const validateCell = vi.fn((_cell: Item, value: GridCell) =>
            value === rejected ? false : value === edited ? normalized : true
        );
        let change: EditorProps["onChange"] | undefined;
        const DraftEditor: ProvideEditorComponent<GridCell> = ({ onChange, value, isValid }) => {
            React.useLayoutEffect(() => {
                change = onChange;
            }, [onChange]);
            return (
                <input
                    aria-label="editor"
                    aria-invalid={!isValid}
                    value={value.kind === GridCellKind.Text ? value.data : ""}
                    readOnly
                />
            );
        };
        const ReplacementEditor: ProvideEditorComponent<GridCell> = props => <DraftEditor {...props} />;
        function overlay(Editor = DraftEditor) {
            return editor.overlay(firstCell, { portalElementRef, validateCell, provideEditor: () => Editor });
        }

        try {
            const { rerender } = render(overlay());
            const initialChange = change;
            if (initialChange === undefined) throw new Error("Editor has not mounted");
            // Capture the old callback now and release it only after replacement commits.
            const delayedChange = Promise.resolve().then(() => initialChange(rejected));

            if (replacement === "portal") portalElementRef.current = nextPortal;
            rerender(overlay(replacement === "portal" ? DraftEditor : ReplacementEditor));
            const currentChange = change;
            if (currentChange === undefined) throw new Error("Replacement editor has not mounted");
            act(() => currentChange(edited));
            expect(screen.getByRole("textbox")).toHaveProperty("value", normalized.data);
            const validationCalls = validateCell.mock.calls.length;

            await act(async () => delayedChange);
            const input = screen.getByRole("textbox");
            const draft = {
                value: (input as HTMLInputElement).value,
                invalid: input.getAttribute("aria-invalid"),
                validationCalls: validateCell.mock.calls.length,
            };
            pressEnter();
            flush();
            expect({ ...draft, completions: editor.onFinish.mock.calls }).toEqual({
                value: normalized.data,
                invalid: "false",
                validationCalls,
                completions: [[firstCell, normalized, [0, 1]]],
            });
        } finally {
            nextPortal.remove();
        }
    });

    test("ignores a change reentered from completion while the editor is still mounted", () => {
        const onFinish = vi.fn();
        const editor = setup(onFinish);
        const rejected = { ...content, data: "late" };
        const validateCell = vi.fn((_cell: Item, value: GridCell) => value !== rejected);
        const DraftEditor: ProvideEditorComponent<GridCell> = ({ onChange, onFinishedEditing, value, isValid }) => (
            <button
                aria-invalid={!isValid}
                onClick={() => {
                    onFinish.mockImplementationOnce(() => onChange(rejected));
                    onFinishedEditing(value, [1, 0]);
                }}
            >
                {value.kind === GridCellKind.Text ? value.data : ""}
            </button>
        );
        render(editor.overlay(firstCell, { validateCell, provideEditor: () => DraftEditor }));
        const validationCalls = validateCell.mock.calls.length;
        fireEvent.click(screen.getByRole("button", { name: content.data }));
        const button = screen.getByRole("button");
        expect(button.textContent).toBe(content.data);
        expect(button.getAttribute("aria-invalid")).toBe("false");
        expect(validateCell).toHaveBeenCalledTimes(validationCalls);
        expect(onFinish.mock.calls).toEqual([[firstCell, content, [1, 0]]]);
    });

    test("accepts a change during StrictMode layout replay with stable callback identity", () => {
        const editor = setup();
        const changes: EditorProps["onChange"][] = [];
        const ReplayEditor: ProvideEditorComponent<GridCell> = ({ onChange, value }) => {
            React.useLayoutEffect(() => {
                changes.push(onChange);
                if (changes.length === 2) onChange(edited);
            }, [onChange]);
            return <input aria-label="editor" value={value.kind === GridCellKind.Text ? value.data : ""} readOnly />;
        };
        render(<React.StrictMode>{editor.overlay(firstCell, { provideEditor: () => ReplayEditor })}</React.StrictMode>);
        expect(changes).toHaveLength(2);
        expect(changes[0]).toBe(changes[1]);
        expect(screen.getByRole("textbox")).toHaveProperty("value", edited.data);
        pressEnter();
        flush();
        expect(editor.onFinish.mock.calls).toEqual([[firstCell, edited, [0, 1]]]);
    });

    test("StrictMode replay leaves future keyboard and custom completion active", () => {
        const editor = setup();
        const secondCell: Item = [1, 0];
        const { rerender } = render(<React.StrictMode>{editor.overlay()}</React.StrictMode>);
        pressEnter();
        flush();
        rerender(<React.StrictMode>{editor.overlay(secondCell)}</React.StrictMode>);
        act(() => editor.retained()(edited, [-1, 0]));
        expect(editor.onFinish.mock.calls).toEqual([
            [firstCell, content, [0, 1]],
            [secondCell, edited, [-1, 0]],
        ]);
    });
});
