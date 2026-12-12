import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/source-serif-4/opsz.css";
import Landing from "./Landing";
import "./landing.css";

createRoot(document.getElementById("landing-root")!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
);
