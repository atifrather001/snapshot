// Builds a believable "captured screenshot" for the demo flow (and for the 3D
// hero texture) so the editor is usable without screen-recording permission.
export function makeSampleCapture(width = 1600, height = 1000): string {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d")!;

  g.fillStyle = "#FFFFFF";
  g.fillRect(0, 0, width, height);

  // Sidebar
  g.fillStyle = "#F7F9FB";
  g.fillRect(0, 0, 250, height);
  g.fillStyle = "#E2E7EC";
  g.fillRect(250, 0, 1, height);

  // Sidebar brand
  g.fillStyle = "#087ACC";
  roundRect(g, 24, 26, 34, 34, 9);
  g.fill();
  g.fillStyle = "#FFFFFF";
  g.font = "600 17px Montserrat, sans-serif";
  g.fillText("S", 36, 50);
  g.fillStyle = "#1F242B";
  g.font = "600 16px Montserrat, sans-serif";
  g.fillText("Northwind", 70, 49);

  const nav = ["Overview", "Captures", "Library", "Team", "Analytics", "Settings"];
  nav.forEach((label, i) => {
    const y = 92 + i * 44;
    if (i === 0) {
      g.fillStyle = "#E8F2FB";
      roundRect(g, 16, y - 20, 218, 36, 8);
      g.fill();
      g.fillStyle = "#087ACC";
    } else {
      g.fillStyle = "#6B7480";
    }
    g.font = "500 13.5px Noto Sans, sans-serif";
    g.fillText(label, 46, y + 3);
    g.fillStyle = i === 0 ? "#087ACC" : "#AEB7C0";
    roundRect(g, 26, y - 9, 14, 14, 4);
    g.fill();
  });

  // Top bar
  g.fillStyle = "#FBFCFD";
  g.fillRect(251, 0, width - 251, 68);
  g.fillStyle = "#E2E7EC";
  g.fillRect(251, 68, width - 251, 1);
  g.fillStyle = "#1F242B";
  g.font = "600 21px Montserrat, sans-serif";
  g.fillText("Overview", 300, 42);
  g.fillStyle = "#FFFFFF";
  roundRect(g, width - 380, 18, 240, 32, 16);
  g.fill();
  g.strokeStyle = "#E2E7EC";
  g.stroke();
  g.fillStyle = "#98A2AD";
  g.font = "400 12.5px Noto Sans, sans-serif";
  g.fillText("Search captures…", width - 358, 39);
  g.fillStyle = "#087ACC";
  roundRect(g, width - 128, 18, 96, 32, 16);
  g.fill();
  g.fillStyle = "#FFFFFF";
  g.font = "600 12.5px Montserrat, sans-serif";
  g.fillText("Share", width - 100, 39);

  // KPI cards
  const kpis = [
    { label: "Captures this month", value: "1,284", delta: "+12.4%" },
    { label: "Avg. review time", value: "2m 18s", delta: "-8.1%" },
    { label: "Shared with team", value: "846", delta: "+21.0%" },
  ];
  kpis.forEach((k, i) => {
    const x = 300 + i * 396;
    g.fillStyle = "#FFFFFF";
    roundRect(g, x, 100, 372, 132, 14);
    g.fill();
    g.strokeStyle = "#E2E7EC";
    g.stroke();
    g.fillStyle = "#6B7480";
    g.font = "500 12.5px Noto Sans, sans-serif";
    g.fillText(k.label.toUpperCase(), x + 24, 132);
    g.fillStyle = "#1F242B";
    g.font = "600 34px Montserrat, sans-serif";
    g.fillText(k.value, x + 24, 182);
    g.fillStyle = k.delta.startsWith("-") ? "#60C447" : "#087ACC";
    g.font = "600 12.5px Noto Sans, sans-serif";
    g.fillText(k.delta, x + 24, 208);
  });

  // Chart card
  g.fillStyle = "#FFFFFF";
  roundRect(g, 300, 260, 764, 360, 14);
  g.fill();
  g.strokeStyle = "#E2E7EC";
  g.stroke();
  g.fillStyle = "#1F242B";
  g.font = "600 15px Montserrat, sans-serif";
  g.fillText("Capture volume", 324, 296);
  g.fillStyle = "#98A2AD";
  g.font = "400 12px Noto Sans, sans-serif";
  g.fillText("Last 12 weeks", 324, 316);

  g.strokeStyle = "#EDF1F4";
  for (let i = 0; i < 5; i++) {
    const y = 348 + i * 52;
    g.beginPath();
    g.moveTo(324, y);
    g.lineTo(1040, y);
    g.stroke();
  }
  const bars = [42, 66, 54, 88, 73, 96, 61, 104, 82, 118, 94, 132];
  bars.forEach((v, i) => {
    const x = 344 + i * 58;
    const h = v * 1.9;
    const grad = g.createLinearGradient(0, 620 - h, 0, 620);
    grad.addColorStop(0, "#199CF4");
    grad.addColorStop(1, "#087ACC");
    g.fillStyle = grad;
    roundRect(g, x, 620 - h, 34, h, 6);
    g.fill();
  });

  // Right column list
  g.fillStyle = "#FFFFFF";
  roundRect(g, 1088, 260, width - 1088 - 300, 360, 14);
  g.fill();
  g.strokeStyle = "#E2E7EC";
  g.stroke();
  g.fillStyle = "#1F242B";
  g.font = "600 15px Montserrat, sans-serif";
  g.fillText("Recent captures", 1112, 296);
  const rows = ["API handshake flow", "Checkout regression", "Onboarding tour", "Billing retry logic"];
  rows.forEach((r, i) => {
    const y = 330 + i * 66;
    g.fillStyle = "#E8F2FB";
    roundRect(g, 1112, y, 44, 44, 8);
    g.fill();
    g.fillStyle = "#087ACC";
    g.font = "600 13px Montserrat, sans-serif";
    g.fillText(String(i + 1), 1128, y + 28);
    g.fillStyle = "#1F242B";
    g.font = "500 13px Noto Sans, sans-serif";
    g.fillText(r, 1170, y + 20);
    g.fillStyle = "#98A2AD";
    g.font = "400 11.5px Noto Sans, sans-serif";
    g.fillText(["12 min ago", "1 hr ago", "3 hrs ago", "Yesterday"][i], 1170, y + 38);
    if (i < rows.length - 1) {
      g.fillStyle = "#EDF1F4";
      g.fillRect(1112, y + 54, width - 1112 - 300, 1);
    }
  });

  // Bottom table
  g.fillStyle = "#FFFFFF";
  roundRect(g, 300, 646, width - 600, 300, 14);
  g.fill();
  g.strokeStyle = "#E2E7EC";
  g.stroke();
  g.fillStyle = "#1F242B";
  g.font = "600 15px Montserrat, sans-serif";
  g.fillText("Annotations waiting on review", 324, 684);
  const cols = ["Capture", "Owner", "Status", "Updated"];
  cols.forEach((c2, i) => {
    g.fillStyle = "#98A2AD";
    g.font = "600 11px Noto Sans, sans-serif";
    g.fillText(c2.toUpperCase(), 324 + i * 280, 716);
  });
  const data = [
    ["Checkout regression.png", "A. Rahman", "In review", "Today"],
    ["API handshake flow.png", "M. Chen", "Approved", "Today"],
    ["Onboarding tour.mp4", "S. Patel", "Draft", "Yesterday"],
  ];
  data.forEach((row, r) => {
    const y = 748 + r * 46;
    g.fillStyle = "#F4F6F8";
    g.fillRect(312, y + 16, width - 624, 1);
    row.forEach((cell, i) => {
      g.fillStyle = i === 2 ? (cell === "Approved" ? "#2F8F3E" : cell === "Draft" ? "#9A6A00" : "#087ACC") : "#3C444D";
      g.font = i === 0 ? "500 12.5px Noto Sans, sans-serif" : "400 12.5px Noto Sans, sans-serif";
      g.fillText(cell, 324 + i * 280, y);
    });
  });

  return c.toDataURL("image/png");
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
