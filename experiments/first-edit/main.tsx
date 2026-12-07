import * as React from "react";
import { createRoot } from "react-dom/client";
import DataEditor, { GridCellKind } from "../../packages/core/dist/esm/index.js";
import "../../packages/core/dist/index.css";
const params = new URLSearchParams(location.search);
const number = params.has("number");
const lifecycle = params.has("lifecycle");
window.results = {
    latency: null,
    saved: null,
    react: React.version,
    events: [],
    activations: [],
    edits: [],
    finishes: [],
    selections: [],
    cells: {},
};
let start;
document.addEventListener(
    "keydown",
    e => {
        start ??= performance.now();
        window.results.events.push({
            type: "keydown",
            trusted: e.isTrusted,
            key: e.key,
            time: performance.now(),
            target: e.target instanceof Element ? e.target.tagName : null,
        });
    },
    true
);
document.addEventListener("focusin", e => {
    window.results.events.push({
        type: "focusin",
        time: performance.now(),
        target: e.target instanceof Element ? e.target.tagName : null,
    });
    if (start && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) window.results.latency ??= performance.now() - start;
});
let finishFirstEditor: (() => void) | undefined;
let changeFirstEditor: (() => void) | undefined;
function LifecycleEditor({ value, onChange, onFinishedEditing, isValid, first }) {
    React.useLayoutEffect(() => {
        if (first) {
            finishFirstEditor = () => onFinishedEditing(value, [1, 0]);
            changeFirstEditor = () => onChange({ ...value, data: "stale" });
        }
    }, [first, onChange, onFinishedEditing, value]);
    return (
        <input
            aria-label={first ? "First custom editor" : "Replacement custom editor"}
            aria-invalid={!isValid}
            autoFocus
            value={value.data}
            onChange={event => onChange({ ...value, data: event.target.value })}
            onKeyDown={event => {
                if (event.key !== "Tab") return;
                event.preventDefault();
                event.stopPropagation();
                onFinishedEditing(value, [0, 1]);
            }}
        />
    );
}

function FirstEditor(props) {
    return <LifecycleEditor {...props} first={true} />;
}

function ReplacementEditor(props) {
    return <LifecycleEditor {...props} first={false} />;
}

function App() {
    const [cells, setCells] = React.useState({});
    const [selection, setSelection] = React.useState();
    const [replace, setReplace] = React.useState(false);
    const provideEditor = React.useCallback(() => (replace ? ReplacementEditor : FirstEditor), [replace]);
    return (
        <>
            {lifecycle && (
                <div className="click-outside-ignore">
                    <button onClick={() => setReplace(true)}>Replace editor</button>
                    <button onClick={() => finishFirstEditor?.()}>Invoke previous completion</button>
                    <button onClick={() => changeFirstEditor?.()}>Invoke previous change</button>
                </div>
            )}
            <DataEditor
                provideEditor={lifecycle ? provideEditor : undefined}
                validateCell={lifecycle ? (_, value) => value.data !== "stale" : undefined}
                width={700}
                height={400}
                columns={[
                    { title: number ? "Number" : "Text", width: 200 },
                    { title: "Adjacent", width: 200 },
                ]}
                rows={5}
                onCellActivated={(_, event) => {
                    window.results.activations.push({ ...event, time: performance.now() });
                }}
                getCellContent={location => {
                    const value = cells[location.join(",")] ?? (number ? 0 : "original");
                    return number
                        ? {
                              kind: GridCellKind.Number,
                              data: Number(value),
                              displayData: String(value),
                              allowOverlay: true,
                          }
                        : {
                              kind: GridCellKind.Text,
                              data: String(value),
                              displayData: String(value),
                              allowOverlay: true,
                          };
                }}
                onCellEdited={(location, cell) => {
                    window.results.edits.push({ location, cell, time: performance.now() });
                    window.results.saved = cell.data;
                    const key = location.join(",");
                    window.results.cells[key] = cell.data;
                    setCells(previous => ({ ...previous, [key]: cell.data }));
                }}
                onFinishedEditing={(cell, movement) => {
                    window.results.finishes.push({ cell: cell ?? null, movement, time: performance.now() });
                }}
                gridSelection={selection}
                onGridSelectionChange={next => {
                    window.results.selections.push({ cell: next.current?.cell ?? null, time: performance.now() });
                    setSelection(next);
                }}
            />
        </>
    );
}
createRoot(document.getElementById("root")).render(<App />);
