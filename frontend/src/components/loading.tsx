import LogoLoader from "./LogoLoader";

interface LoadingProps {
  size?: number;
  label?: string;
}

/**
 * Fullscreen transparent loading overlay using the animated layered LogoLoader.
 */
export default function Loading({
  size = 96,
  label = "Loading...",
}: LoadingProps = {}) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-white/70 backdrop-blur-[1px]">
      <LogoLoader size={size} label={label} />
      {label && <p className="text-sm text-gray-500">{label}</p>}
    </div>
  );
}
