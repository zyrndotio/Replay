import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 18,
          background: "linear-gradient(145deg, #fff4e8 0%, #f8c5b6 100%)",
          color: "#503c34",
          fontSize: 42,
          fontWeight: 700,
          boxShadow: "inset 0 0 0 4px rgba(255,255,255,.75)",
        }}
      >
        R
      </div>
    ),
    size
  );
}
