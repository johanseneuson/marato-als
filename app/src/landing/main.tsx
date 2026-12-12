import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/inter/opsz.css";
import Landing from "./Landing";
import "./landing.css";

createRoot(document.getElementById("landing-root")!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
);
