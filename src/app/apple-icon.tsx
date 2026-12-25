import { ImageResponse } from "next/og";

// Home-screen icon: the same mark as the sidebar, a blue tile with an N.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#0a68ff", color: "#fff", fontSize: 112, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>
        N
      </div>
    ),
    size,
  );
}
