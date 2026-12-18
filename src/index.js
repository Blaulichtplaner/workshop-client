import { BlpWorkshops } from "./component.js";

if (!customElements.get("blp-workshops")) {
    customElements.define("blp-workshops", BlpWorkshops);
}
