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
});
