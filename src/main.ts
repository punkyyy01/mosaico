import { mount } from "svelte";
import App from "./lib/ui/App.svelte";
import "@fontsource-variable/inter";
import "./styles/tokens.css";
import "./styles/base.css";

export default mount(App, { target: document.getElementById("app")! });
