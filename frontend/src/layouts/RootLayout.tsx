import { Outlet, useLocation } from "react-router";
import { AmbientLayer } from "@/components/ambient/AmbientLayer";

export function RootLayout() {
  const location = useLocation();
  const showAmbient = location.pathname !== "/";

  return (
    <div className="relative min-h-screen w-full">
      {showAmbient ? <AmbientLayer /> : null}
      <div className="relative z-10 min-h-screen flex flex-col">
        <Outlet />
      </div>
    </div>
  );
}
