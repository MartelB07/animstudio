// AnimationTimeline.jsx
// ─────────────────────────────────────────────────────────────────────────────
// This component lives BELOW the drawing canvas.
// It manages frames, playback, FPS, and onion skinning.
//
// PROPS it receives from App.jsx:
//   frames         – array of { id, dataURL } objects (each frame's image data)
//   currentFrame   – index of the frame being drawn right now
//   onFrameSelect  – call this when user clicks a frame thumbnail
//   onFrameAdd     – call this to add a blank frame after current
//   onFrameDupe    – call this to duplicate the current frame
//   onFrameDelete  – call this to delete the current frame
//   onPlaybackTick – called every tick during playback with the next frame index
//   fps            – current frames-per-second value
//   onFpsChange    – call this when user changes FPS
//   onionSkin      – boolean, whether onion skinning is on
//   onOnionToggle  – call this to toggle onion skinning
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from "react";

export default function AnimationTimeline({
  frames        = [],
  currentFrame  = 0,
  onFrameSelect,
  onFrameAdd,
  onFrameDupe,
  onFrameDelete,
  onPlaybackTick,
  fps           = 12,
  onFpsChange,
  onionSkin     = false,
  onOnionToggle,
}) {
  const [playing, setPlaying]   = useState(false);
  const intervalRef             = useRef(null);
  const playHeadRef             = useRef(currentFrame);

  // ── Keep playhead ref in sync with prop
  useEffect(() => { playHeadRef.current = currentFrame; }, [currentFrame]);

  // ── Start / stop playback interval
  useEffect(() => {
    if (playing) {
      intervalRef.current = setInterval(() => {
        const next = (playHeadRef.current + 1) % Math.max(frames.length, 1);
        playHeadRef.current = next;
        onPlaybackTick?.(next);
      }, 1000 / fps);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [playing, fps, frames.length]);

  // ── Stop playback if frames drop to 1
  useEffect(() => {
    if (frames.length <= 1) setPlaying(false);
  }, [frames.length]);

  const togglePlay = () => setPlaying(p => !p);

  const stopPlayback = () => {
    setPlaying(false);
    onFrameSelect?.(0);
  };

  // ── Styles
  const s = {
    root: {
      height: 160,
      background: "#0e0e20",
      borderTop: "1px solid #2a2a4a",
      display: "flex",
      flexDirection: "column",
      userSelect: "none",
      flexShrink: 0,
    },
    toolbar: {
      height: 38,
      background: "#13132a",
      borderBottom: "1px solid #2a2a4a",
      display: "flex",
      alignItems: "center",
      padding: "0 12px",
      gap: 8,
      flexShrink: 0,
    },
    iconBtn: (active, danger) => ({
      width: 28, height: 28,
      border: "1px solid " + (active ? "#7c3aed" : danger ? "#4a1515" : "#2a2a4a"),
      borderRadius: 6,
      background: active ? "#7c3aed22" : "transparent",
      color: danger ? "#f87171" : active ? "#a78bfa" : "#8888bb",
      cursor: "pointer",
      fontSize: 13,
      display: "flex", alignItems: "center", justifyContent: "center",
      transition: "all .15s",
    }),
    playBtn: {
      width: 32, height: 32,
      border: "none", borderRadius: 8,
      background: playing ? "#6d28d9" : "#7c3aed",
      color: "#fff",
      cursor: "pointer",
      fontSize: 14,
      display: "flex", alignItems: "center", justifyContent: "center",
      boxShadow: "0 0 0 2px #a78bfa44",
    },
    sep: {
      width: 1, height: 20,
      background: "#2a2a4a",
      margin: "0 2px",
    },
    label: {
      fontSize: 10,
      color: "#5555aa",
      letterSpacing: 1,
      textTransform: "uppercase",
    },
    fpsRow: {
      display: "flex", alignItems: "center", gap: 6,
    },
    fpsInput: {
      width: 42, height: 24,
      background: "#1a1a3a",
      border: "1px solid #2a2a4a",
      borderRadius: 5,
      color: "#a0a0cc",
      fontSize: 12,
      textAlign: "center",
      outline: "none",
    },
    onionBtn: (active) => ({
      padding: "3px 10px",
      border: "1px solid " + (active ? "#7c3aed" : "#2a2a4a"),
      borderRadius: 6,
      background: active ? "#7c3aed22" : "transparent",
      color: active ? "#a78bfa" : "#6666aa",
      cursor: "pointer",
      fontSize: 11,
      transition: "all .15s",
    }),
    frameCount: {
      fontSize: 11,
      color: "#5555aa",
      marginLeft: "auto",
    },
    framesRow: {
      flex: 1,
      display: "flex",
      alignItems: "center",
      gap: 6,
      padding: "8px 12px",
      overflowX: "auto",
      overflowY: "hidden",
    },
    thumb: (active) => ({
      flexShrink: 0,
      width: 80, height: 56,
      borderRadius: 6,
      border: "2px solid " + (active ? "#7c3aed" : "#2a2a4a"),
      background: "#1a1a2e",
      cursor: "pointer",
      position: "relative",
      overflow: "hidden",
      transition: "border-color .15s, transform .1s",
      transform: active ? "translateY(-2px)" : "none",
      boxShadow: active ? "0 4px 16px #7c3aed44" : "none",
    }),
    thumbImg: {
      width: "100%", height: "100%",
      objectFit: "cover",
      display: "block",
    },
    thumbLabel: {
      position: "absolute",
      bottom: 2, left: 0, right: 0,
      textAlign: "center",
      fontSize: 9,
      color: "#ffffff88",
      pointerEvents: "none",
    },
    addBtn: {
      flexShrink: 0,
      width: 80, height: 56,
      borderRadius: 6,
      border: "2px dashed #2a2a4a",
      background: "transparent",
      color: "#3a3a6a",
      cursor: "pointer",
      fontSize: 22,
      display: "flex", alignItems: "center", justifyContent: "center",
      transition: "all .15s",
    },
  };

  return (
    <div style={s.root}>
      {/* ── TOOLBAR ── */}
      <div style={s.toolbar}>

        {/* Playback controls */}
        <button style={s.playBtn} onClick={togglePlay} title={playing ? "Pause" : "Play"}>
          {playing ? "⏸" : "▶"}
        </button>
        <button style={s.iconBtn(false, false)} onClick={stopPlayback} title="Stop">
          ⏹
        </button>

        <div style={s.sep}/>

        {/* Frame controls */}
        <button style={s.iconBtn(false, false)} onClick={onFrameAdd}  title="New frame">＋</button>
        <button style={s.iconBtn(false, false)} onClick={onFrameDupe} title="Duplicate frame">⧉</button>
        <button
          style={s.iconBtn(false, frames.length > 1)}
          onClick={() => frames.length > 1 && onFrameDelete?.()}
          title="Delete frame"
        >
          🗑
        </button>

        <div style={s.sep}/>

        {/* FPS */}
        <div style={s.fpsRow}>
          <span style={s.label}>FPS</span>
          <input
            type="number"
            min={1} max={60}
            value={fps}
            style={s.fpsInput}
            onChange={e => onFpsChange?.(Math.min(60, Math.max(1, Number(e.target.value))))}
          />
        </div>

        <div style={s.sep}/>

        {/* Onion skin toggle */}
        <button style={s.onionBtn(onionSkin)} onClick={onOnionToggle} title="Onion skinning">
          👁 Onion skin
        </button>

        {/* Frame counter */}
        <span style={s.frameCount}>
          Frame {currentFrame + 1} / {frames.length}
        </span>
      </div>

      {/* ── FRAME THUMBNAILS ── */}
      <div style={s.framesRow}>
        {frames.map((frame, i) => (
          <div
            key={frame.id}
            style={s.thumb(i === currentFrame)}
            onClick={() => { if (!playing) onFrameSelect?.(i); }}
            title={`Frame ${i + 1}`}
          >
            {frame.dataURL ? (
              <img src={frame.dataURL} style={s.thumbImg} alt={`Frame ${i + 1}`}/>
            ) : (
              <div style={{ width: "100%", height: "100%", background: "#1a1a2e" }}/>
            )}
            <div style={s.thumbLabel}>{i + 1}</div>
          </div>
        ))}

        {/* Add frame button */}
        <button style={s.addBtn} onClick={onFrameAdd} title="Add frame">+</button>
      </div>
    </div>
  );
}
