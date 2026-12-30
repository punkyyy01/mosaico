import { mount } from "svelte";
import { releaseAfterClick } from "./lib/ui/focus";
import App from "./lib/ui/App.svelte";
import "@fontsource-variable/inter";
import "./styles/tokens.css";
import "./styles/base.css";

releaseAfterClick();

export default mount(App, { target: document.getElementById("app")! });
