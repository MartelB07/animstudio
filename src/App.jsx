// App.jsx
// ─────────────────────────────────────────────────────────────────────────────
// This is the "parent" component. It owns the frame data and passes it
// down to both the canvas (DrawingCanvas) and the timeline (AnimationTimeline).
//
// Think of it like a director: it doesn't draw or play itself, it just
// coordinates between the two panels.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useRef, useCallback, useEffect } from "react";
import DrawingCanvas      from "./drawing-canvas";
import AnimationTimeline  from "./AnimationTimeline";

// A helper to make a brand-new blank frame object
function makeFrame(id) {
  return { id, dataURL: null };
}

export default function App() {
  // ── FRAME STATE
  // frames is an array like: [{ id: 0, dataURL: "data:image/png;base64,..." }, ...]
  // dataURL is a snapshot image of what's drawn on that frame.
  const [frames,       setFrames]       = useState([makeFrame(0)]);
  const [currentFrame, setCurrentFrame] = useState(0);
  const nextId                          = useRef(1);

  // ── PLAYBACK & SETTINGS
  const [fps,       setFps]       = useState(12);
  const [onionSkin, setOnionSkin] = useState(false);

  // ── REF TO THE CANVAS so App can call its methods (save, load, clear)
  // We use a "callback ref" pattern: DrawingCanvas calls this with its API
  const canvasApi = useRef(null);

  // This is called by DrawingCanvas once it's ready, handing us its methods
  const registerCanvasApi = useCallback((api) => {
    canvasApi.current = api;
  }, []);

  // ── SAVE current canvas pixels into the current frame's dataURL
  const saveCurrentFrame = useCallback(() => {
    if (!canvasApi.current) return;
    const dataURL = canvasApi.current.exportDataURL();
    setFrames(prev => prev.map((f, i) =>
      i === currentFrame ? { ...f, dataURL } : f
    ));
  }, [currentFrame]);

  // ── SWITCH to a different frame:
  //    1. Save what's on canvas into current frame
  //    2. Load the new frame's pixels onto the canvas
  const switchToFrame = useCallback((index) => {
    if (!canvasApi.current) return;
    // Save current frame first
    const dataURL = canvasApi.current.exportDataURL();
    setFrames(prev => {
      const updated = prev.map((f, i) =>
        i === currentFrame ? { ...f, dataURL } : f
      );
      // Now load the target frame
      const target = updated[index];
      canvasApi.current.loadDataURL(target?.dataURL ?? null);
      return updated;
    });
    setCurrentFrame(index);
  }, [currentFrame]);

  // ── ADD a blank frame after the current one
  const handleFrameAdd = useCallback(() => {
    saveCurrentFrame();
    const newFrame = makeFrame(nextId.current++);
    setFrames(prev => {
      const copy = [...prev];
      copy.splice(currentFrame + 1, 0, newFrame);
      return copy;
    });
    const newIndex = currentFrame + 1;
    setCurrentFrame(newIndex);
    // Small delay so state updates before we clear the canvas
    setTimeout(() => canvasApi.current?.clearCanvas(), 20);
  }, [currentFrame, saveCurrentFrame]);

  // ── DUPLICATE the current frame
  const handleFrameDupe = useCallback(() => {
    if (!canvasApi.current) return;
    const dataURL  = canvasApi.current.exportDataURL();
    const newFrame = { id: nextId.current++, dataURL };
    setFrames(prev => {
      const copy = [...prev];
      copy.splice(currentFrame + 1, 0, newFrame);
      return copy;
    });
    setCurrentFrame(currentFrame + 1);
  }, [currentFrame]);

  // ── DELETE the current frame (must keep at least 1)
  const handleFrameDelete = useCallback(() => {
    if (frames.length <= 1) return;
    const newFrames = frames.filter((_, i) => i !== currentFrame);
    const newIndex  = Math.min(currentFrame, newFrames.length - 1);
    setFrames(newFrames);
    setCurrentFrame(newIndex);
    setTimeout(() => {
      canvasApi.current?.loadDataURL(newFrames[newIndex]?.dataURL ?? null);
    }, 20);
  }, [frames, currentFrame]);

  // ── PLAYBACK TICK — called by timeline every N ms during play
  const handlePlaybackTick = useCallback((nextIndex) => {
    if (!canvasApi.current) return;
    canvasApi.current.loadDataURL(frames[nextIndex]?.dataURL ?? null);
    setCurrentFrame(nextIndex);
  }, [frames]);

  // ── Get the previous frame's dataURL for onion skinning
  const onionDataURL = onionSkin && currentFrame > 0
    ? frames[currentFrame - 1]?.dataURL
    : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", overflow: "hidden" }}>
      {/* Canvas takes all remaining height above the timeline */}
      <div style={{ flex: 1, overflow: "hidden" }}>
        <DrawingCanvas
          registerApi={registerCanvasApi}
          onionDataURL={onionDataURL}
          frameIndex={currentFrame}
          totalFrames={frames.length}
        />
      </div>

      {/* Timeline sits at the bottom */}
      <AnimationTimeline
        frames={frames}
        currentFrame={currentFrame}
        onFrameSelect={switchToFrame}
        onFrameAdd={handleFrameAdd}
        onFrameDupe={handleFrameDupe}
        onFrameDelete={handleFrameDelete}
        onPlaybackTick={handlePlaybackTick}
        fps={fps}
        onFpsChange={setFps}
        onionSkin={onionSkin}
        onOnionToggle={() => setOnionSkin(o => !o)}
      />
    </div>
  );
}
