import { client } from "../db/index";
import { RedirectManager } from "./redirects";

export const redirectManager = new RedirectManager(client);
