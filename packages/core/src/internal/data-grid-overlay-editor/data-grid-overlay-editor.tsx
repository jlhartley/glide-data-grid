import * as React from "react";
import { createPortal } from "react-dom";
import { useCommittedRef } from "../../common/use-committed-ref.js";

import ClickOutsideContainer from "../click-outside-container/click-outside-container.js";
import { makeCSSStyle, type Theme, ThemeContext } from "../../common/styles.js";
import type { GetCellRendererCallback } from "../../cells/cell-types.js";
import {
    type EditableGridCell,
    type GridCell,
    isEditableGridCell,
    isInnerOnlyCell,
    isObjectEditorCallbackResult,
    type Item,
    type ProvideEditorCallback,
    type ProvideEditorCallbackResult,
    type ProvideEditorComponent,
    type Rectangle,
    type ValidatedGridCell,
} from "../data-grid/data-grid-types.js";

import type { CellActivatedEventArgs } from "../data-grid/event-args.js";
import { DataGridOverlayEditorStyle } from "./data-grid-overlay-editor-style.js";
import type { OverlayImageEditorProps } from "./private/image-overlay-editor.js";
import { useStayOnScreen } from "./use-stay-on-screen.js";

type MovementDirection = -1 | 0 | 1;
type Movement = readonly [MovementDirection, MovementDirection];

type ImageEditorType = React.ComponentType<OverlayImageEditorProps>;

interface DataGridOverlayEditorProps {
    readonly target: Rectangle;
    readonly cell: Item;
    readonly content: GridCell;
    readonly className?: string;
    readonly id: string;
    readonly initialValue?: string;
    readonly bloom?: readonly [number, number];
    readonly theme: Theme;
    readonly onFinishEditing: (newCell: GridCell | undefined, movement: Movement) => void;
    readonly forceEditMode: boolean;
    readonly highlight: boolean;
    readonly portalElementRef?: React.RefObject<HTMLElement>;
    readonly imageEditorOverride?: ImageEditorType;
    readonly getCellRenderer: GetCellRendererCallback;
    readonly markdownDivCreateNode?: (content: string) => DocumentFragment;
    readonly provideEditor?: ProvideEditorCallback<GridCell>;
    readonly activation: CellActivatedEventArgs;
    readonly validateCell?: (
        cell: Item,
        newValue: EditableGridCell,
        prevValue: GridCell
    ) => boolean | ValidatedGridCell;
    readonly isOutsideClick?: (e: MouseEvent | TouchEvent) => boolean;
    readonly customEventTarget?: HTMLElement | Window | Document;
}

const DataGridOverlayEditor: React.FunctionComponent<DataGridOverlayEditorProps> = p => {
    const { content, forceEditMode, cell, validateCell, getCellRenderer, provideEditor, activation, portalElementRef } =
        p;
    const { onFinishEditing: onFinishEditingIn } = p;

    const [tempValue, setTempValueRaw] = React.useState<GridCell | undefined>(forceEditMode ? content : undefined);
    const lastValueRef = useCommittedRef(tempValue ?? content);

    const [isValid, setIsValid] = React.useState(() => {
        if (validateCell === undefined) return true;
        return !(isEditableGridCell(content) && validateCell?.(cell, content, content) === false);
    });

    const [editorProvider, useLabel] = React.useMemo((): [ProvideEditorCallbackResult<GridCell>, boolean] | [] => {
        if (isInnerOnlyCell(content)) return [];
        const cellWithLocation = { ...content, location: cell, activation } as GridCell & {
            location: Item;
            activation: CellActivatedEventArgs;
        };
        const external = provideEditor?.(cellWithLocation);
        if (external !== undefined) return [external, false];
        return [getCellRenderer(content)?.provideEditor?.(cellWithLocation), false];
    }, [cell, content, getCellRenderer, provideEditor, activation]);

    const [CustomEditor, styleOverrideIn] = isObjectEditorCallbackResult(editorProvider)
        ? [editorProvider.editor, editorProvider.styleOverride]
        : [editorProvider, undefined];

    // The default portal is a DOM lookup, not a React ref: initialize it without
    // a corrective render. Custom ref targets are resolved after attachment.
    const [portalElement, setPortalElement] = React.useState<HTMLElement | null>(() =>
        portalElementRef === undefined ? document.getElementById("portal") : null
    );
    const finished = React.useRef(false);
    const setTempValue = React.useCallback(
        (newVal: GridCell | undefined) => {
            if (finished.current) return;
            if (validateCell !== undefined && newVal !== undefined && isEditableGridCell(newVal)) {
                const validResult = validateCell(cell, newVal, lastValueRef.current);
                if (validResult === false) {
                    setIsValid(false);
                } else if (typeof validResult === "object") {
                    newVal = validResult;
                    setIsValid(true);
                } else {
                    setIsValid(true);
                }
            }
            setTempValueRaw(newVal);
        },
        [cell, validateCell, lastValueRef]
    );

    const { ref, style: stayOnScreenStyle } = useStayOnScreen();
    const finishSession = React.useCallback<DataGridOverlayEditorProps["onFinishEditing"]>(
        (newCell, movement) => {
            if (finished.current) return;
            finished.current = true;
            onFinishEditingIn(isValid ? newCell : undefined, movement);
        },
        [isValid, onFinishEditingIn]
    );

    // A different editor type resets completion handlers without resetting the session's draft.
    const [renderedEditor, setRenderedEditor] = React.useState({ type: CustomEditor, key: 0 });
    if (renderedEditor.type !== CustomEditor) {
        setRenderedEditor({ type: CustomEditor, key: renderedEditor.key + 1 });
    }

    React.useLayoutEffect(() => {
        const nextPortal = p.portalElementRef?.current ?? document.getElementById("portal");
        if (nextPortal !== portalElement) setPortalElement(nextPortal);
        // Ref targets can be replaced without changing the ref object. Recheck
        // on changes to props or local render state, as the original renderer did.
    }, [p, portalElement, tempValue, isValid, stayOnScreenStyle]);
    React.useEffect(() => {
        if (portalElement === null) {
            // A later sibling's ref may attach after this component's layout effect.
            const attached = portalElementRef?.current ?? document.getElementById("portal");
            if (attached !== null) {
                setPortalElement(attached);
                return;
            }
            // eslint-disable-next-line no-console
            console.error(
                'Cannot open Data Grid overlay editor, because portal not found. Please, either provide a portalElementRef or add `<div id="portal" />` as the last child of your `<body>`.'
            );
        }
    }, [portalElement, portalElementRef]);
    if (portalElement === null || portalElement === undefined) return null;

    // Moving the portal also remounts the lifetime boundary.
    return createPortal(
        <OverlayEditorLifetime
            key={renderedEditor.key}
            overlay={p}
            CustomEditor={CustomEditor}
            editorProvider={editorProvider}
            useLabel={useLabel}
            overlayRef={ref}
            styleOverride={{ ...styleOverrideIn, ...stayOnScreenStyle }}
            tempValue={tempValue}
            isValid={isValid}
            setTempValue={setTempValue}
            finishSession={finishSession}
        />,
        portalElement
    );
};

interface OverlayEditorLifetimeProps {
    readonly overlay: DataGridOverlayEditorProps;
    readonly CustomEditor: ProvideEditorComponent<GridCell> | undefined;
    readonly editorProvider: ProvideEditorCallbackResult<GridCell>;
    readonly useLabel: boolean | undefined;
    readonly overlayRef: React.RefCallback<HTMLElement | null>;
    readonly styleOverride: React.CSSProperties;
    readonly tempValue: GridCell | undefined;
    readonly isValid: boolean;
    readonly setTempValue: (value: GridCell | undefined) => void;
    readonly finishSession: DataGridOverlayEditorProps["onFinishEditing"];
}

function EditorLiveness({ activeRef }: { readonly activeRef: React.RefObject<boolean> }) {
    // This sibling runs before the editor's layout effects, including StrictMode replay.
    React.useLayoutEffect(() => {
        activeRef.current = true;
        return () => {
            activeRef.current = false;
        };
    }, [activeRef]);
    return null;
}

function OverlayEditorLifetime({
    overlay,
    CustomEditor,
    editorProvider,
    useLabel,
    overlayRef,
    styleOverride,
    tempValue,
    isValid,
    setTempValue,
    finishSession,
}: OverlayEditorLifetimeProps) {
    const {
        target,
        content,
        className,
        id,
        initialValue,
        bloom,
        theme,
        forceEditMode,
        highlight,
        portalElementRef,
        imageEditorOverride,
        markdownDivCreateNode,
        activation,
        isOutsideClick,
        customEventTarget,
    } = overlay;
    const activeRef = React.useRef(false);
    const setTempValueRef = useCommittedRef(setTempValue);
    const onEditorChange = React.useCallback<OverlayEditorLifetimeProps["setTempValue"]>(
        value => {
            if (activeRef.current) setTempValueRef.current(value);
        },
        [setTempValueRef]
    );
    const pendingMovement = React.useRef<Movement | undefined>(undefined);
    const onFinishEditing = React.useCallback<DataGridOverlayEditorProps["onFinishEditing"]>(
        (newCell, movement) => {
            if (activeRef.current) finishSession(newCell, movement);
        },
        [finishSession]
    );

    const onClickOutside = React.useCallback(() => {
        onFinishEditing(tempValue, [0, 0]);
    }, [tempValue, onFinishEditing]);

    const onEditorFinished = React.useCallback(
        (newValue: GridCell | undefined, movement?: Movement) => {
            onFinishEditing(newValue, movement ?? pendingMovement.current ?? [0, 0]);
        },
        [onFinishEditing]
    );

    const onKeyDown = React.useCallback(
        (event: React.KeyboardEvent) => {
            let save = false;
            let movement: Movement;
            if (event.key === "Escape") {
                event.stopPropagation();
                event.preventDefault();
                movement = [0, 0];
            } else if (
                event.key === "Enter" &&
                // The shift key is reserved for multi-line editing
                // to allow inserting new lines without closing the editor.
                !event.shiftKey
            ) {
                event.stopPropagation();
                event.preventDefault();
                movement = [0, 1];
                save = true;
            } else if (event.key === "Tab") {
                event.stopPropagation();
                event.preventDefault();
                movement = [event.shiftKey ? -1 : 1, 0];
                save = true;
            } else {
                // An ordinary key's timer could consume a later motion and discard the edit.
                return;
            }

            pendingMovement.current = movement;
            window.setTimeout(() => {
                const pending = pendingMovement.current;
                if (pending !== undefined) onFinishEditing(save ? tempValue : undefined, pending);
            }, 0);
        },
        [onFinishEditing, tempValue]
    );

    const targetValue = tempValue ?? content;
    let pad = true;
    let editor: React.ReactNode;
    let style = true;
    if (CustomEditor !== undefined && editorProvider !== undefined) {
        pad = editorProvider.disablePadding !== true;
        style = editorProvider.disableStyling !== true;
        editor = (
            <CustomEditor
                portalElementRef={portalElementRef}
                isHighlighted={highlight}
                activation={activation}
                onChange={onEditorChange}
                value={targetValue}
                initialValue={initialValue}
                onFinishedEditing={onEditorFinished}
                validatedSelection={isEditableGridCell(targetValue) ? targetValue.selectionRange : undefined}
                forceEditMode={forceEditMode}
                target={target}
                imageEditorOverride={imageEditorOverride}
                markdownDivCreateNode={markdownDivCreateNode}
                isValid={isValid}
                theme={theme}
            />
        );
    }

    let classWrap = style ? "gdg-style" : "gdg-unstyle";
    if (!isValid) {
        classWrap += " gdg-invalid";
    }

    if (pad) {
        classWrap += " gdg-pad";
    }

    const bloomX = bloom?.[0] ?? 1;
    const bloomY = bloom?.[1] ?? 1;

    return (
        <ThemeContext.Provider value={theme}>
            <EditorLiveness activeRef={activeRef} />
            <ClickOutsideContainer
                style={makeCSSStyle(theme)}
                className={className}
                onClickOutside={onClickOutside}
                isOutsideClick={isOutsideClick}
                customEventTarget={customEventTarget}
            >
                <DataGridOverlayEditorStyle
                    ref={overlayRef}
                    id={id}
                    className={classWrap}
                    style={styleOverride}
                    as={useLabel === true ? "label" : undefined}
                    targetX={target.x - bloomX}
                    targetY={target.y - bloomY}
                    targetWidth={target.width + bloomX * 2}
                    targetHeight={target.height + bloomY * 2}
                >
                    <div className="gdg-clip-region" onKeyDown={onKeyDown}>
                        {editor}
                    </div>
                </DataGridOverlayEditorStyle>
            </ClickOutsideContainer>
        </ThemeContext.Provider>
    );
}

export default DataGridOverlayEditor;
