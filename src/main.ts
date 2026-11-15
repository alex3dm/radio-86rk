import "./style.css";
import { App } from "./ui/app";

const root = document.querySelector<HTMLElement>("#app");
if (root) void new App(root).start();
