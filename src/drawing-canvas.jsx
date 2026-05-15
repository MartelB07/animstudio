// drawing-canvas.jsx  (updated for animation support)
// ─────────────────────────────────────────────────────────────────────────────
// Changes from v1:
//   • Accepts a `registerApi` prop — on mount, we hand App.jsx three methods:
//       exportDataURL()   → returns a PNG data URL of the current canvas
//       loadDataURL(url)  → replaces canvas content with a saved PNG
//       clearCanvas()     → wipes the canvas back to the background color
//   • Accepts an `onionDataURL` prop — when set, renders the previous frame
//     as a faint ghost layer behind the drawing area
//   • Accepts `frameIndex` and `totalFrames` props for the status display
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef, useCallback } from "react";

const COLORS = [
  "#FFFFFF","#C8C8C8","#888888","#444444",
  "#FF6B6B","#FF9F43","#FECA57","#48DBFB",
  "#1DD1A1","#54A0FF","#A29BFE","#FD79A8",
  "#E17055","#00B894","#0984E3","#6C5CE7",
];

const BRUSH_SIZES = [2, 5, 10, 18, 28, 42];

const TOOLS = [
  { id: "pencil",   label: "Pencil",    icon: "✏️" },
  { id: "brush",    label: "Brush",     icon: "🖌️" },
  { id: "eraser",   label: "Eraser",    icon: "⬜" },
  { id: "line",     label: "Line",      icon: "╱"  },
  { id: "rect",     label: "Rectangle", icon: "▭"  },
  { id: "ellipse",  label: "Ellipse",   icon: "◯"  },
  { id: "fill",     label: "Fill",      icon: "🪣" },
  { id: "select",   label: "Select",    icon: "↖"  },
];

const BG_COLOR = "#1a1a2e";

export default function DrawingCanvas({
  registerApi,    // function — App.jsx gives us this to hand back our API
  onionDataURL,   // string | null — previous frame's image for ghost overlay
  frameIndex  = 0,
  totalFrames = 1,
}) {
  const canvasRef      = useRef(null);
  const fabricRef      = useRef(null);
  const isDrawingShape = useRef(false);
  const shapeOrigin    = useRef({ x: 0, y: 0 });
  const activeShape    = useRef(null);

  const [tool,        setTool]        = useState("pencil");
  const [color,       setColor]       = useState("#FFFFFF");
  const [brushSize,   setBrushSize]   = useState(5);
  const [fabricReady, setFabricReady] = useState(false);
  const [canUndo,     setCanUndo]     = useState(false);
  const [canRedo,     setCanRedo]     = useState(false);
  const [zoom,        setZoom]        = useState(100);
  const [customColor, setCustomColor] = useState("#FFFFFF");

  const history   = useRef([]);
  const redoStack = useRef([]);

  // ── LOAD FABRIC ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (window.fabric) { setFabricReady(true); return; }
    const script    = document.createElement("script");
    script.src      = "https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js";
    script.onload   = () => setFabricReady(true);
    document.head.appendChild(script);
  }, []);

  // ── INIT CANVAS ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!fabricReady || !canvasRef.current) return;
    const { fabric } = window;

    const fc = new fabric.Canvas(canvasRef.current, {
      isDrawingMode:   true,
      backgroundColor: BG_COLOR,
      width:  900,
      height: 540,
      selection: false,
    });
    fabricRef.current = fc;
    saveSnapshot(fc);

    fc.on("object:added",    () => { redoStack.current = []; saveSnapshot(fc); });
    fc.on("object:modified", () => { redoStack.current = []; saveSnapshot(fc); });

    // ── REGISTER API with parent (App.jsx) ────────────────────────────────
    // We expose three methods so App can save/restore frames
    registerApi?.({
      exportDataURL: () => fc.toDataURL({ format: "png", quality: 1 }),

      loadDataURL: (dataURL) => {
        if (!dataURL) {
          // Blank frame — just clear
          fc.clear();
          fc.setBackgroundColor(BG_COLOR, fc.renderAll.bind(fc));
          history.current = [];
          redoStack.current = [];
          saveSnapshot(fc);
          return;
        }
        const { fabric: fab } = window;
        fab.Image.fromURL(dataURL, (img) => {
          fc.clear();
          fc.setBackgroundColor(BG_COLOR, () => {});
          img.set({ left: 0, top: 0, selectable: false, evented: false });
          // Scale image to fill canvas if sizes differ
          img.scaleToWidth(fc.getWidth());
          fc.add(img);
          fc.renderAll();
          history.current = [];
          redoStack.current = [];
          saveSnapshot(fc);
        });
      },

      clearCanvas: () => {
        fc.clear();
        fc.setBackgroundColor(BG_COLOR, fc.renderAll.bind(fc));
        history.current = [];
        redoStack.current = [];
        saveSnapshot(fc);
      },
    });

    return () => fc.dispose();
  }, [fabricReady]);

  // ── APPLY TOOL ───────────────────────────────────────────────────────────
  useEffect(() => {
    const fc = fabricRef.current;
    if (!fc) return;
    const { fabric } = window;

    fc.off("mouse:down");
    fc.off("mouse:move");
    fc.off("mouse:up");
    activeShape.current    = null;
    isDrawingShape.current = false;

    if (tool === "select") {
      fc.isDrawingMode = false;
      fc.selection     = true;
      fc.forEachObject(o => { o.selectable = true; o.evented = true; });
      return;
    }

    fc.selection = false;
    fc.forEachObject(o => { o.selectable = false; o.evented = false; });

    if (tool === "eraser") {
      fc.isDrawingMode = true;
      const b = new fabric.PencilBrush(fc);
      b.width = brushSize * 3;
      b.color = BG_COLOR;
      fc.freeDrawingBrush = b;
      return;
    }

    if (tool === "pencil") {
      fc.isDrawingMode    = true;
      const b             = new fabric.PencilBrush(fc);
      b.width             = brushSize;
      b.color             = color;
      b.strokeLineCap     = "round";
      fc.freeDrawingBrush = b;
      return;
    }

    if (tool === "brush") {
      fc.isDrawingMode    = true;
      const b             = new fabric.PencilBrush(fc);
      b.width             = brushSize * 2.5;
      b.color             = color + "BB";
      b.strokeLineCap     = "round";
      fc.freeDrawingBrush = b;
      return;
    }

    if (["line","rect","ellipse"].includes(tool)) {
      fc.isDrawingMode = false;

      fc.on("mouse:down", opt => {
        isDrawingShape.current = true;
        const ptr = fc.getPointer(opt.e);
        shapeOrigin.current = { x: ptr.x, y: ptr.y };

        const shared = {
          left: ptr.x, top: ptr.y,
          stroke: color, strokeWidth: brushSize,
          fill: "transparent",
          selectable: false, evented: false,
          originX: "left", originY: "top",
        };

        let shape;
        if      (tool === "rect")    shape = new fabric.Rect({ ...shared, width: 0, height: 0, rx: 2 });
        else if (tool === "ellipse") shape = new fabric.Ellipse({ ...shared, rx: 0, ry: 0 });
        else                         shape = new fabric.Line([ptr.x, ptr.y, ptr.x, ptr.y], {
          stroke: color, strokeWidth: brushSize, selectable: false, evented: false, strokeLineCap: "round",
        });

        activeShape.current = shape;
        fc.add(shape);
      });

      fc.on("mouse:move", opt => {
        if (!isDrawingShape.current || !activeShape.current) return;
        const ptr = fc.getPointer(opt.e);
        const { x: ox, y: oy } = shapeOrigin.current;
        if (tool === "rect") {
          activeShape.current.set({
            left: Math.min(ptr.x, ox), top: Math.min(ptr.y, oy),
            width: Math.abs(ptr.x - ox), height: Math.abs(ptr.y - oy),
          });
        } else if (tool === "ellipse") {
          activeShape.current.set({
            left: Math.min(ptr.x, ox), top: Math.min(ptr.y, oy),
            rx: Math.abs(ptr.x - ox) / 2, ry: Math.abs(ptr.y - oy) / 2,
          });
        } else {
          activeShape.current.set({ x2: ptr.x, y2: ptr.y });
        }
        fc.renderAll();
      });

      fc.on("mouse:up", () => {
        isDrawingShape.current = false;
        activeShape.current    = null;
        redoStack.current      = [];
        saveSnapshot(fc);
      });
    }

    if (tool === "fill") {
      fc.isDrawingMode = false;
      fc.on("mouse:down", opt => {
        const ptr = fc.getPointer(opt.e);
        const circle = new fabric.Circle({
          left: ptr.x - 30, top: ptr.y - 30,
          radius: 30, fill: color,
          selectable: false, evented: false, opacity: 0.85,
        });
        fc.add(circle);
        redoStack.current = [];
        saveSnapshot(fc);
      });
    }
  }, [tool, color, brushSize]);

  // ── SNAPSHOT HELPERS ─────────────────────────────────────────────────────
  function saveSnapshot(fc) {
    history.current.push(fc.toJSON());
    if (history.current.length > 60) history.current.shift();
    setCanUndo(history.current.length > 1);
    setCanRedo(false);
  }

  const undo = useCallback(() => {
    const fc = fabricRef.current;
    if (!fc || history.current.length <= 1) return;
    redoStack.current.push(history.current.pop());
    const prev = history.current[history.current.length - 1];
    fc.loadFromJSON(prev, () => { fc.renderAll(); setCanUndo(history.current.length > 1); setCanRedo(true); });
  }, []);

  const redo = useCallback(() => {
    const fc = fabricRef.current;
    if (!fc || !redoStack.current.length) return;
    const next = redoStack.current.pop();
    history.current.push(next);
    fc.loadFromJSON(next, () => { fc.renderAll(); setCanUndo(true); setCanRedo(redoStack.current.length > 0); });
  }, []);

  // ── KEYBOARD SHORTCUTS ───────────────────────────────────────────────────
  useEffect(() => {
    const handle = e => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key === "z") { e.preventDefault(); undo(); }
      if (ctrl && e.key === "y") { e.preventDefault(); redo(); }
      if (e.key === "e") setTool("eraser");
      if (e.key === "p") setTool("pencil");
      if (e.key === "b") setTool("brush");
      if (e.key === "r") setTool("rect");
      if (e.key === "l") setTool("line");
      if (e.key === "o") setTool("ellipse");
      if (e.key === "s") setTool("select");
      if (e.key === "f") setTool("fill");
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [undo, redo]);

  // ── CANVAS ACTIONS ───────────────────────────────────────────────────────
  const clearCanvas = () => {
    const fc = fabricRef.current;
    if (!fc) return;
    fc.clear();
    fc.setBackgroundColor(BG_COLOR, fc.renderAll.bind(fc));
    history.current  = [];
    redoStack.current = [];
    saveSnapshot(fc);
  };

  const exportPNG = () => {
    const fc = fabricRef.current;
    if (!fc) return;
    const a  = document.createElement("a");
    a.href   = fc.toDataURL({ format: "png", quality: 1 });
    a.download = `frame-${frameIndex + 1}.png`;
    a.click();
  };

  const handleZoom = (delta) => {
    const fc      = fabricRef.current;
    if (!fc) return;
    const newZoom = Math.min(200, Math.max(25, zoom + delta));
    fc.setZoom(newZoom / 100);
    setZoom(newZoom);
  };

  // ── STYLES ───────────────────────────────────────────────────────────────
  const s = {
    root: {
      display: "flex", height: "100%", background: "#0d0d1a",
      fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
      color: "#e8e8f0", overflow: "hidden",
    },
    sidebar: {
      width: 68, background: "#13132a", borderRight: "1px solid #2a2a4a",
      display: "flex", flexDirection: "column", alignItems: "center",
      padding: "12px 0", gap: 4, flexShrink: 0,
    },
    logo: { fontSize: 20, marginBottom: 12, fontWeight: 700, color: "#a78bfa" },
    toolBtn: (active) => ({
      width: 44, height: 44, border: "none", borderRadius: 10, cursor: "pointer",
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: 16, transition: "all .15s",
      background: active ? "#7c3aed" : "transparent",
      color:      active ? "#fff"    : "#8888bb",
      boxShadow:  active ? "0 0 0 2px #a78bfa44" : "none",
    }),
    divider: { width: 32, height: 1, background: "#2a2a4a", margin: "6px 0" },
    main: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
    topbar: {
      height: 48, background: "#13132a", borderBottom: "1px solid #2a2a4a",
      display: "flex", alignItems: "center", padding: "0 16px", gap: 12, flexShrink: 0,
    },
    topBtn: (disabled) => ({
      padding: "5px 12px", border: "1px solid #2a2a4a", borderRadius: 7,
      background: "transparent", color: disabled ? "#444466" : "#a0a0cc",
      cursor: disabled ? "not-allowed" : "pointer", fontSize: 12, transition: "all .15s",
    }),
    topBtnDanger: {
      padding: "5px 12px", border: "1px solid #3d1515", borderRadius: 7,
      background: "transparent", color: "#f87171", cursor: "pointer", fontSize: 12,
    },
    topBtnPrimary: {
      padding: "5px 14px", border: "none", borderRadius: 7,
      background: "#7c3aed", color: "#fff", cursor: "pointer", fontSize: 12, fontWeight: 500,
    },
    sep: { width: 1, height: 24, background: "#2a2a4a", margin: "0 4px" },
    zoomLabel: { fontSize: 12, color: "#6666aa", minWidth: 44, textAlign: "center" },
    frameTag: {
      fontSize: 11, color: "#5555aa",
      background: "#1a1a3a", padding: "3px 8px", borderRadius: 5,
      border: "1px solid #2a2a4a",
    },
    canvasWrap: {
      flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
      background: "#0d0d1a", overflow: "auto",
      backgroundImage: "radial-gradient(circle, #1e1e3a 1px, transparent 1px)",
      backgroundSize: "24px 24px",
      position: "relative",
    },
    canvasShell: {
      boxShadow: "0 8px 48px #000a, 0 0 0 1px #2a2a4a",
      borderRadius: 4, overflow: "hidden", position: "relative",
    },
    onionOverlay: {
      position: "absolute", top: 0, left: 0,
      width: "100%", height: "100%",
      opacity: 0.25, pointerEvents: "none",
      objectFit: "cover", borderRadius: 4,
    },
    rightPanel: {
      width: 200, background: "#13132a", borderLeft: "1px solid #2a2a4a",
      display: "flex", flexDirection: "column", padding: 14, gap: 14, flexShrink: 0,
    },
    panelTitle: {
      fontSize: 10, fontWeight: 600, letterSpacing: 1,
      textTransform: "uppercase", color: "#5555aa", marginBottom: 4,
    },
    colorGrid: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 5 },
    colorSwatch: (c, active) => ({
      width: "100%", aspectRatio: "1", borderRadius: 5, border: "none",
      background: c, cursor: "pointer",
      boxShadow: active ? `0 0 0 2px #fff, 0 0 0 4px ${c}` : "0 0 0 1px #ffffff18",
      transition: "transform .1s, box-shadow .1s",
      transform: active ? "scale(1.15)" : "scale(1)",
    }),
    sizeRow: { display: "flex", gap: 5, alignItems: "center", flexWrap: "wrap" },
    sizeBtn: (sz, active) => ({
      width: 28, height: 28, borderRadius: "50%", border: "none",
      background: active ? "#7c3aed" : "#1e1e3c", cursor: "pointer",
      display: "flex", alignItems: "center", justifyContent: "center",
      boxShadow: active ? "0 0 0 2px #a78bfa" : "none",
    }),
    sizeDot: (sz) => ({
      width: Math.min(sz * 0.8, 14), height: Math.min(sz * 0.8, 14),
      borderRadius: "50%", background: "#e8e8f0",
    }),
    shortcutRow: {
      fontSize: 11, color: "#55558a", display: "flex", justifyContent: "space-between",
    },
    kbd: {
      background: "#1e1e3c", padding: "1px 5px", borderRadius: 3,
      border: "1px solid #2a2a4a", fontSize: 10, color: "#8888bb",
    },
  };

  return (
    <div style={s.root}>
      {/* ── LEFT TOOLBAR ── */}
      <div style={s.sidebar}>
        <div style={s.logo}>✦</div>
        {TOOLS.map(t => (
          <button key={t.id} title={t.label} style={s.toolBtn(tool === t.id)} onClick={() => setTool(t.id)}>
            {t.icon}
          </button>
        ))}
        <div style={s.divider}/>
        <div style={{
          width: 36, height: 36, borderRadius: 8, background: color,
          border: "2px solid #3a3a6a", boxShadow: "inset 0 0 0 1px #ffffff22",
        }}/>
      </div>

      {/* ── MAIN ── */}
      <div style={s.main}>
        <div style={s.topbar}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "#7c7ccc", marginRight: 4 }}>
            Untitled Project
          </span>
          <span style={s.frameTag}>Frame {frameIndex + 1} / {totalFrames}</span>
          <div style={s.sep}/>
          <button style={s.topBtn(!canUndo)} onClick={undo} disabled={!canUndo}>↩ Undo</button>
          <button style={s.topBtn(!canRedo)} onClick={redo} disabled={!canRedo}>↪ Redo</button>
          <div style={s.sep}/>
          <button style={s.topBtn(false)} onClick={() => handleZoom(-25)}>−</button>
          <span style={s.zoomLabel}>{zoom}%</span>
          <button style={s.topBtn(false)} onClick={() => handleZoom(25)}>+</button>
          <div style={s.sep}/>
          <button style={s.topBtnDanger} onClick={clearCanvas}>Clear</button>
          <div style={{ flex: 1 }}/>
          <button style={s.topBtnPrimary} onClick={exportPNG}>↓ Export PNG</button>
        </div>

        <div style={s.canvasWrap}>
          {!fabricReady ? (
            <div style={{ color: "#5555aa", fontSize: 14 }}>Loading canvas…</div>
          ) : (
            <div style={s.canvasShell}>
              <canvas ref={canvasRef}/>
              {/* ── ONION SKIN OVERLAY ── */}
              {onionDataURL && (
                <img src={onionDataURL} style={s.onionOverlay} alt="onion skin"/>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── RIGHT PANEL ── */}
      <div style={s.rightPanel}>
        <div>
          <div style={s.panelTitle}>Color</div>
          <div style={s.colorGrid}>
            {COLORS.map(c => (
              <button key={c} style={s.colorSwatch(c, color === c)}
                onClick={() => setColor(c)} title={c}/>
            ))}
          </div>
          <div style={{ marginTop: 8, display: "flex", gap: 6, alignItems: "center" }}>
            <input type="color" value={customColor}
              onChange={e => { setCustomColor(e.target.value); setColor(e.target.value); }}
              style={{ width: 28, height: 28, border: "none", padding: 0, borderRadius: 5, cursor: "pointer", background: "none" }}
              title="Custom color"
            />
            <span style={{ fontSize: 11, color: "#5555aa" }}>Custom</span>
          </div>
        </div>

        <div style={s.divider}/>

        <div>
          <div style={s.panelTitle}>Size</div>
          <div style={s.sizeRow}>
            {BRUSH_SIZES.map(sz => (
              <button key={sz} style={s.sizeBtn(sz, brushSize === sz)}
                onClick={() => setBrushSize(sz)} title={`${sz}px`}>
                <div style={s.sizeDot(sz)}/>
              </button>
            ))}
          </div>
          <input type="range" min={1} max={60} value={brushSize}
            onChange={e => setBrushSize(Number(e.target.value))}
            style={{ width: "100%", marginTop: 8, accentColor: "#7c3aed" }}
          />
          <div style={{ fontSize: 11, color: "#5555aa", textAlign: "right" }}>{brushSize}px</div>
        </div>

        <div style={s.divider}/>

        <div>
          <div style={s.panelTitle}>Shortcuts</div>
          {[
            ["Pencil","P"],["Brush","B"],["Eraser","E"],
            ["Line","L"],["Rect","R"],["Ellipse","O"],
            ["Fill","F"],["Select","S"],
            ["Undo","⌘Z"],["Redo","⌘Y"],
          ].map(([label, key]) => (
            <div key={label} style={s.shortcutRow}>
              <span>{label}</span><kbd style={s.kbd}>{key}</kbd>
            </div>
          ))}
        </div>

        <div style={{ flex: 1 }}/>

        <div style={{
          background: "#0d0d1a", borderRadius: 8, padding: "8px 10px",
          fontSize: 11, color: "#5555aa", lineHeight: 1.5,
        }}>
          <span style={{ color: "#7c7ccc", fontWeight: 600 }}>
            {TOOLS.find(t => t.id === tool)?.label}
          </span><br/>
          {tool === "pencil"  && "Hard-edged freehand strokes."}
          {tool === "brush"   && "Soft, semi-transparent strokes."}
          {tool === "eraser"  && "Paints over with the background."}
          {tool === "line"    && "Click and drag to draw a straight line."}
          {tool === "rect"    && "Click and drag to draw a rectangle."}
          {tool === "ellipse" && "Click and drag to draw an ellipse."}
          {tool === "fill"    && "Click to place a filled circle."}
          {tool === "select"  && "Click objects to select and move them."}
        </div>
      </div>
    </div>
  );
}
