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
    type Rectangle,
    type ValidatedGridCell,
} from "../data-grid/data-grid-types.js";

import type { CellActivatedEventArgs } from "../data-grid/event-args.js";
import { DataGridOverlayEditorStyle } from "./data-grid-overlay-editor-style.js";
import type { OverlayImageEditorProps } from "./private/image-overlay-editor.js";
import { useStayOnScreen } from "./use-stay-on-screen.js";

type MovementDirection = -1 | 0 | 1;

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
    readonly onFinishEditing: (
        newCell: GridCell | undefined,
        movement: readonly [MovementDirection, MovementDirection]
    ) => void;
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
    const {
        target,
        content,
        onFinishEditing: onFinishEditingIn,
        forceEditMode,
        initialValue,
        imageEditorOverride,
        markdownDivCreateNode,
        highlight,
        className,
        theme,
        id,
        cell,
        bloom,
        portalElementRef,
        validateCell,
        getCellRenderer,
        provideEditor,
        isOutsideClick,
        customEventTarget,
        activation,
    } = p;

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
    // A child can remount within the same grid editing session.
    const editorLifetime = React.useMemo(() => ({ CustomEditor, portalElement }), [CustomEditor, portalElement]);
    const committedEditorLifetime = useCommittedRef(editorLifetime);
    const active = React.useRef(true);
    React.useLayoutEffect(() => {
        active.current = true;
        return () => {
            active.current = false;
        };
    }, []);

    const customMotion = React.useRef<{
        lifetime: typeof editorLifetime;
        movement: readonly [MovementDirection, MovementDirection];
    } | undefined>(undefined);
    const finished = React.useRef(false);
    const onFinishEditing = React.useCallback<typeof onFinishEditingIn>(
        (newCell, movement) => {
            if (!active.current || committedEditorLifetime.current !== editorLifetime || finished.current) return;
            finished.current = true;
            onFinishEditingIn(isValid ? newCell : undefined, movement);
        },
        [committedEditorLifetime, editorLifetime, isValid, onFinishEditingIn]
    );

    const setTempValue = React.useCallback(
        (newVal: GridCell | undefined) => {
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

    const onClickOutside = React.useCallback(() => {
        onFinishEditing(tempValue, [0, 0]);
    }, [tempValue, onFinishEditing]);

    const onEditorFinished = React.useCallback(
        (newValue: GridCell | undefined, movement?: readonly [MovementDirection, MovementDirection]) => {
            const pending = customMotion.current;
            const inheritedMovement = pending?.lifetime === editorLifetime ? pending.movement : undefined;
            onFinishEditing(newValue, movement ?? inheritedMovement ?? [0, 0]);
        },
        [editorLifetime, onFinishEditing]
    );

    const onKeyDown = React.useCallback(
        async (event: React.KeyboardEvent) => {
            let save = false;
            let movement: readonly [MovementDirection, MovementDirection];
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

            customMotion.current = { lifetime: editorLifetime, movement };
            window.setTimeout(() => {
                const pending = customMotion.current;
                if (pending?.lifetime === editorLifetime) {
                    onFinishEditing(save ? tempValue : undefined, pending.movement);
                }
            }, 0);
        },
        [editorLifetime, onFinishEditing, tempValue]
    );

    const targetValue = tempValue ?? content;

    const { ref, style: stayOnScreenStyle } = useStayOnScreen();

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
                onChange={setTempValue}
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

    const styleOverride = { ...styleOverrideIn, ...stayOnScreenStyle };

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

    let classWrap = style ? "gdg-style" : "gdg-unstyle";
    if (!isValid) {
        classWrap += " gdg-invalid";
    }

    if (pad) {
        classWrap += " gdg-pad";
    }

    const bloomX = bloom?.[0] ?? 1;
    const bloomY = bloom?.[1] ?? 1;

    return createPortal(
        <ThemeContext.Provider value={theme}>
            <ClickOutsideContainer
                style={makeCSSStyle(theme)}
                className={className}
                onClickOutside={onClickOutside}
                isOutsideClick={isOutsideClick}
                customEventTarget={customEventTarget}
            >
                <DataGridOverlayEditorStyle
                    ref={ref}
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
        </ThemeContext.Provider>,
        portalElement
    );
};

export default DataGridOverlayEditor;
