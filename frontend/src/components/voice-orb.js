/**
 * Draw the voice-orb canvas for the supplied animation time.
 * This is visual rendering only; speech capture and inference happen elsewhere.
 */
// Canvas orb preserves the welcome screen's visual language without extra assets.
export function draw(canvas, time) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w) return;
  const scale = Math.min(devicePixelRatio || 1, 2);
  if (
    canvas.width !== Math.round(w * scale) ||
    canvas.height !== Math.round(h * scale)
  ) {
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.globalCompositeOperation = "screen";
  const mode = canvas.closest(".orb-control").dataset.state;
  const active =
    mode === "processing" || mode === "listening" || mode === "speaking";
  const wave = Number(canvas.dataset.wave ?? 0.35);
  const colors = active
    ? ["#ab9aff", "#5f81ff", "#ac57ff", "#e1b7ff"]
    : ["#b9cbe8", "#7898c8", "#9992c5", "#d7e1f0"];
  colors.forEach((color, j) => {
    const speed =
      mode === "paused"
        ? 0
        : mode === "speaking"
          ? 0.00055
          : mode === "listening"
            ? 0.00095
            : mode === "processing"
              ? 0.0004
              : 0.00022;
    const phase = time * (speed + j * (speed / 7)) + j * 1.45;
    ctx.beginPath();
    for (let x = 8; x < w - 8; x += 2) {
      const p = (x - w / 2) / (w / 2),
        envelope = Math.pow(Math.max(0, 1 - Math.abs(p)), 1.7);
      const pulses =
        Math.sin(p * (8 + j * 1.6) + phase) * 0.62 +
        Math.sin(p * (15 - j * 1.3) - phase * 1.2) * 0.28 +
        Math.sin(p * 23 + phase * 0.5) * 0.1;
      const y = h / 2 + pulses * (11 + j * 4.6) * wave * envelope * 3;
      if (x === 8) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = j === 0 ? 2.2 : 1.35;
    ctx.shadowBlur = active ? 10 : 5;
    ctx.shadowColor = color;
    ctx.stroke();
  });
  const glow = ctx.createLinearGradient(0, 0, w, 0);
  glow.addColorStop(0, "#ffffff00");
  glow.addColorStop(0.3, active ? "#c8c0ff" : "#b9cbe8");
  glow.addColorStop(0.5, active ? "#ffffff" : "#e2eaf4");
  glow.addColorStop(0.7, active ? "#756aff" : "#7898c8");
  glow.addColorStop(1, "#ffffff00");
  ctx.fillStyle = glow;
  ctx.fillRect(9, h / 2 - 1, w - 18, 2);
  ctx.globalCompositeOperation = "source-over";
}
