import React, { useEffect, useRef } from "react";

interface WaveformVisualizerProps {
  peaks: number[];
  progress?: number; // 0..1
  trimStart?: number; // 0..1
  trimEnd?: number; // 0..1
  analyser?: AnalyserNode | null;
  isPlaying?: boolean;
  height?: number;
  accentColor?: string;
  onSeek?: (ratio: number) => void;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  peaks,
  progress = 0,
  trimStart = 0,
  trimEnd = 1,
  analyser = null,
  isPlaying = false,
  height = 132,
  accentColor = "#F59E0B",
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(200, rect.width);
      const h = height;

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, h);

      // Subtle studio horizontal dB reference lines
      ctx.strokeStyle = "rgba(148, 163, 184, 0.09)";
      ctx.lineWidth = 1;
      [0.25, 0.5, 0.75].forEach((row) => {
        const y = Math.round(h * row) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      });

      // Live FFT backdrop spectrum if playing with an analyser
      if (analyser && freqData && isPlaying) {
        analyser.getByteFrequencyData(freqData);
        const specBars = 48;
        const step = Math.max(1, Math.floor(freqData.length / specBars));
        const specW = width / specBars;
        for (let i = 0; i < specBars; i++) {
          const val = freqData[i * step] / 255;
          const barH = val * (h * 0.42);
          ctx.fillStyle = "rgba(245, 158, 11, 0.12)";
          ctx.fillRect(i * specW + 1, h - barH, Math.max(1, specW - 2), barH);
        }
      }

      // Draw waveform bars
      const bars = peaks.length > 0 ? peaks : Array.from({ length: 80 }, () => 0.14);
      const totalGap = width / bars.length;
      const barW = Math.max(2, totalGap * 0.58);
      const centerY = h / 2;

      for (let i = 0; i < bars.length; i++) {
        const ratio = i / bars.length;
        const x = i * totalGap + (totalGap - barW) / 2;
        const amp = Math.max(0.06, bars[i]);
        const barH = amp * (h * 0.78);
        const inTrim = ratio >= trimStart && ratio <= trimEnd;
        const isPassed = ratio <= progress;

        if (!inTrim) {
          ctx.fillStyle = "rgba(71, 85, 105, 0.28)";
        } else if (isPassed) {
          ctx.fillStyle = accentColor;
        } else {
          ctx.fillStyle = "rgba(203, 213, 225, 0.34)";
        }

        ctx.beginPath();
        ctx.roundRect(x, centerY - barH / 2, barW, barH, 2);
        ctx.fill();
      }

      // Trim boundary markers
      if (trimStart > 0.005 || trimEnd < 0.995) {
        const startX = trimStart * width;
        const endX = trimEnd * width;
        ctx.fillStyle = "rgba(9, 12, 18, 0.52)";
        if (startX > 0) ctx.fillRect(0, 0, startX, h);
        if (endX < width) ctx.fillRect(endX, 0, width - endX, h);

        ctx.strokeStyle = "#38BDF8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(startX, 0);
        ctx.lineTo(startX, h);
        ctx.moveTo(endX, 0);
        ctx.lineTo(endX, h);
        ctx.stroke();
      }

      // Active playhead
      if (progress > 0 && progress <= 1) {
        const px = progress * width;
        ctx.strokeStyle = "#FDE68A";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
        ctx.stroke();
      }

      ctx.restore();

      if (isPlaying && analyser) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [peaks, progress, trimStart, trimEnd, analyser, isPlaying, height, accentColor]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSeek || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, x / rect.width));
    onSeek(ratio);
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      style={{ height: `${height}px` }}
      className={`w-full block rounded-lg bg-[#090C12] border border-white/10 ${
        onSeek ? "cursor-pointer" : ""
      }`}
    />
  );
};
