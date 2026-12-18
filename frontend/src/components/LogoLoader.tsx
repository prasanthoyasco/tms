import "./LogoLoader.css";

interface LogoLoaderProps {
  size?: number;
  label?: string;
  className?: string;
}

export default function LogoLoader({
  size = 120,
  label = "Loading",
  className = "",
}: LogoLoaderProps) {
  return (
    <div
      className={`logo-loader ${className}`.trim()}
      style={{ width: size, aspectRatio: "1389 / 2048" }}
      role="status"
      aria-label={label}
    >
      <img
        className="logo-loader__center"
        src="/logo-loader/central_shape.png"
        alt=""
      />
      <img
        className="logo-loader__circle logo-loader__circle--top"
        src="/logo-loader/circle_top_right.png"
        alt=""
      />
      <img
        className="logo-loader__circle logo-loader__circle--middle"
        src="/logo-loader/circle_middle_left.png"
        alt=""
      />
      <img
        className="logo-loader__circle logo-loader__circle--bottom"
        src="/logo-loader/circle_bottom_right.png"
        alt=""
      />
    </div>
  );
}
