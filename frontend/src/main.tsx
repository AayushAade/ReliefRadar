import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { Broken, Missing } from "./pages/missing";

const page = (load: () => Promise<{ default: React.ComponentType }>) => () => load().then((m) => ({ Component: m.default }));

const router = createBrowserRouter([
  {
    ErrorBoundary: Broken,
    HydrateFallback: () => null,
    children: [
      { path: "/", lazy: page(() => import("./pages/landing")) },
      { path: "/report/:code", lazy: page(() => import("./pages/report")) },
      {
        path: "/dashboard",
        lazy: page(() => import("./components/shell/shell")),
        children: [
          { index: true, lazy: page(() => import("./pages/overview")) },
          { path: "live", lazy: page(() => import("./pages/live")) },
          { path: "incidents", lazy: page(() => import("./pages/incidents")) },
          { path: "map", lazy: page(() => import("./pages/map")) },
          { path: "teams", lazy: page(() => import("./pages/teams")) },
          { path: "analytics", lazy: page(() => import("./pages/analytics")) },
          { path: "settings", lazy: page(() => import("./pages/settings")) },
        ],
      },
      { path: "*", Component: Missing },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
